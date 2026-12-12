import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import {
  createServer as createHttpServer,
  type IncomingMessage,
  type Server,
  type ServerResponse
} from 'node:http';
import { createServer as createHttpsServer } from 'node:https';
import { invokeApiHandler } from './ipc/registerIpc';
import { BackupService } from './services/BackupService';

const SESSION_COOKIE = 'rainerbikes_session';
const SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const MAX_BODY_BYTES = 1024 * 1024;
const sessions = new Map<string, number>();
const failedLogins = new Map<string, { count: number; blockedUntil: number }>();
let webPasswordSalt: Buffer;
let webPasswordHash: Buffer;
const blockedRemoteChannels = new Set([
  'lock:getStatus',
  'lock:setupInitialPin',
  'lock:verifyPin',
  'lock:changePin',
  'lock:recoverWithCode',
  'lock:lockNow',
  'system:openPath',
  'system:showItemInFolder',
  'system:selectFolder',
  'system:openExternal',
  'backups:restore',
  'excel:exportSales',
  'excel:exportInventory',
  'excel:exportBalance'
]);

function sendJson(response: ServerResponse, status: number, data: unknown, cookie?: string) {
  response.statusCode = status;
  response.setHeader('Content-Type', 'application/json; charset=utf-8');
  response.setHeader('Cache-Control', 'no-store');
  if (cookie) response.setHeader('Set-Cookie', cookie);
  response.end(JSON.stringify(data));
}

function sessionIdFrom(request: IncomingMessage): string | undefined {
  const cookieHeader = request.headers.cookie;
  if (!cookieHeader) return undefined;

  const entry = cookieHeader.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  return entry?.slice(SESSION_COOKIE.length + 1);
}

function hasSession(request: IncomingMessage): boolean {
  const sessionId = sessionIdFrom(request);
  if (!sessionId) return false;

  const expiresAt = sessions.get(sessionId);
  if (!expiresAt || expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    return false;
  }
  return true;
}

function removeExpiredSessions() {
  const now = Date.now();
  for (const [sessionId, expiresAt] of sessions) {
    if (expiresAt <= now) sessions.delete(sessionId);
  }
}

function createSessionCookie(sessionId: string, secure: boolean): string {
  return `${SESSION_COOKIE}=${sessionId}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_TTL_MS / 1000}${secure ? '; Secure' : ''}`;
}

function clearSessionCookie(secure: boolean): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? '; Secure' : ''}`;
}

function isSameOrigin(request: IncomingMessage, secure: boolean): boolean {
  const origin = request.headers.origin;
  const host = request.headers.host;
  return typeof origin === 'string' && typeof host === 'string'
    && origin === `${secure ? 'https' : 'http'}://${host}`;
}

async function readJson(request: IncomingMessage): Promise<any> {
  const chunks: Buffer[] = [];
  let bytes = 0;

  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    bytes += buffer.length;
    if (bytes > MAX_BODY_BYTES) {
      throw new Error('La solicitud excede el tamaño permitido.');
    }
    chunks.push(buffer);
  }

  if (bytes === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new Error('JSON de solicitud inválido.');
  }
}

function clientAddress(request: IncomingMessage): string {
  return request.socket.remoteAddress || 'unknown';
}

function setSecurityHeaders(response: ServerResponse) {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'no-referrer');
  response.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' data: blob:; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'"
  );
}

function contentType(filePath: string): string {
  const extension = path.extname(filePath).toLowerCase();
  const types: Record<string, string> = {
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.ico': 'image/x-icon',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.webp': 'image/webp',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2'
  };
  return types[extension] || 'application/octet-stream';
}

function serveStaticFile(request: IncomingMessage, response: ServerResponse, staticRoot: string, pathname: string) {
  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    sendJson(response, 400, { message: 'Ruta inválida.' });
    return;
  }

  const root = path.resolve(staticRoot);
  let filePath = path.resolve(root, `.${decodedPath}`);
  if (filePath !== root && !filePath.startsWith(`${root}${path.sep}`)) {
    sendJson(response, 403, { message: 'Ruta no permitida.' });
    return;
  }

  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    filePath = path.join(root, 'index.html');
  }

  if (!fs.existsSync(filePath)) {
    sendJson(response, 503, { message: 'La versión web no está compilada. Ejecuta npm run build:web.' });
    return;
  }

  const html = path.extname(filePath) === '.html';
  response.statusCode = 200;
  response.setHeader('Content-Type', contentType(filePath));
  response.setHeader('Cache-Control', html ? 'no-cache' : 'public, max-age=31536000, immutable');
  if (request.method === 'HEAD') {
    response.end();
    return;
  }
  response.end(fs.readFileSync(filePath));
}

function requestHandler(secure: boolean, staticRoot: string) {
  return (request: IncomingMessage, response: ServerResponse) => {
    setSecurityHeaders(response);
    void handleRequest(request, response, secure, staticRoot).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : 'Error interno del servidor.';
      sendJson(response, message.includes('JSON') || message.includes('tamaño permitido') ? 400 : 500, { message });
    });
  };
}

async function handleRequest(
  request: IncomingMessage,
  response: ServerResponse,
  secure: boolean,
  staticRoot: string
) {
  const url = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
  const { pathname } = url;

  if (pathname === '/api/health' && request.method === 'GET') {
    sendJson(response, 200, { ok: true, secure, lanAccess: secure });
    return;
  }

  if (pathname === '/api/auth/status' && request.method === 'GET') {
    const login = failedLogins.get(clientAddress(request));
    const remainingCooldownSecs = login?.blockedUntil && login.blockedUntil > Date.now()
      ? Math.ceil((login.blockedUntil - Date.now()) / 1000)
      : 0;
    sendJson(response, 200, {
      isLocked: !hasSession(request),
      isSetup: true,
      isTemporarilyBlocked: remainingCooldownSecs > 0,
      remainingCooldownSecs,
      failedAttempts: login?.count || 0,
      timeoutMinutes: 10
    });
    return;
  }

  if (pathname === '/api/auth/login' && request.method === 'POST') {
    if (!isSameOrigin(request, secure)) {
      sendJson(response, 403, { message: 'Origen de solicitud no permitido.' });
      return;
    }
    const body = await readJson(request);
    if (typeof body.password !== 'string' || body.password.length < 12 || body.password.length > 128) {
      sendJson(response, 400, { message: 'La contraseña web debe tener entre 12 y 128 caracteres.' });
      return;
    }
    const address = clientAddress(request);
    const login = failedLogins.get(address);
    if (login?.blockedUntil && login.blockedUntil > Date.now()) {
      const remaining = Math.ceil((login.blockedUntil - Date.now()) / 1000);
      sendJson(response, 429, { message: `Demasiados intentos. Espera ${remaining} segundos.` });
      return;
    }

    const providedHash = scryptSync(body.password, webPasswordSalt, webPasswordHash.length);
    if (!timingSafeEqual(providedHash, webPasswordHash)) {
      const count = (login?.count || 0) + 1;
      const blockedUntil = count >= 5
        ? Date.now() + Math.min(300000, 30000 * (2 ** (count - 5)))
        : 0;
      failedLogins.set(address, { count, blockedUntil });
      sendJson(response, blockedUntil ? 429 : 401, {
        message: blockedUntil
          ? 'Demasiados intentos. La autenticación web está bloqueada temporalmente.'
          : 'Contraseña web incorrecta.'
      });
      return;
    }

    failedLogins.delete(address);
    removeExpiredSessions();
    const sessionId = randomBytes(32).toString('hex');
    sessions.set(sessionId, Date.now() + SESSION_TTL_MS);
    sendJson(response, 200, { success: true, isLocked: false }, createSessionCookie(sessionId, secure));
    return;
  }

  if (pathname === '/api/auth/logout' && request.method === 'POST') {
    if (!isSameOrigin(request, secure)) {
      sendJson(response, 403, { message: 'Origen de solicitud no permitido.' });
      return;
    }
    const sessionId = sessionIdFrom(request);
    if (sessionId) sessions.delete(sessionId);
    sendJson(response, 200, { success: true }, clearSessionCookie(secure));
    return;
  }

  const backupDownload = pathname.match(/^\/api\/backups\/(\d+)\/download$/);
  if (backupDownload && request.method === 'GET') {
    if (!hasSession(request)) {
      sendJson(response, 401, { message: 'Inicia sesión para descargar el respaldo.' });
      return;
    }
    const backup = (BackupService.getBackupList() as any[])
      .find((item) => String(item.id) === backupDownload[1]);
    if (!backup?.file_path) {
      sendJson(response, 404, { message: 'Respaldo no encontrado.' });
      return;
    }

    const fileName = path.basename(String(backup.file_path));
    const backupRoot = path.resolve(BackupService.getBackupDirectory());
    const filePath = path.resolve(String(backup.file_path));
    if (!/^rainerbikes_backup_[\w.-]+\.db$/.test(fileName)
      || !filePath.startsWith(`${backupRoot}${path.sep}`)
      || !fs.existsSync(filePath)
      || !fs.statSync(filePath).isFile()) {
      sendJson(response, 404, { message: 'El archivo de respaldo no está disponible.' });
      return;
    }

    response.statusCode = 200;
    response.setHeader('Content-Type', 'application/octet-stream');
    response.setHeader('Content-Length', fs.statSync(filePath).size);
    response.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    response.setHeader('Cache-Control', 'no-store');
    fs.createReadStream(filePath).pipe(response);
    return;
  }

  if (pathname === '/api/rpc' && request.method === 'POST') {
    if (!isSameOrigin(request, secure)) {
      sendJson(response, 403, { message: 'Origen de solicitud no permitido.' });
      return;
    }
    if (!hasSession(request)) {
      sendJson(response, 401, { message: 'La sesión expiró. Ingresa de nuevo tu contraseña web.' });
      return;
    }
    const body = await readJson(request);
    if (typeof body.channel !== 'string' || !Array.isArray(body.args)) {
      sendJson(response, 400, { message: 'Solicitud RPC inválida.' });
      return;
    }
    if (blockedRemoteChannels.has(body.channel)) {
      sendJson(response, 403, { message: 'Esta operación solo está disponible en el PC anfitrión.' });
      return;
    }

    try {
      const rpcArgs = [...body.args];
      if (body.channel === 'settings:update' && rpcArgs[0] && typeof rpcArgs[0] === 'object') {
        rpcArgs[0] = { ...rpcArgs[0] };
        delete rpcArgs[0].backup_folder_path;
        delete rpcArgs[0].backup_folder_secondary;
      }

      let result: any = await invokeApiHandler(body.channel, rpcArgs, 'web');
      if (body.channel === 'settings:getAll' && result && typeof result === 'object') {
        result = { ...result, backup_folder_path: '', backup_folder_secondary: '' };
      }
      if (body.channel === 'backups:getList' && Array.isArray(result)) {
        result = result.map((backup) => ({
          ...backup,
          file_path: backup.file_path ? path.basename(backup.file_path) : ''
        }));
      }
      if (body.channel === 'backups:checkHealth' && result && typeof result === 'object') {
        const { secondaryDir: _secondaryDir, ...publicHealth } = result;
        result = publicHealth;
      }
      if (body.channel === 'backups:create' && result?.filePath) {
        const backup = (BackupService.getBackupList() as any[])
          .find((item) => item.file_path === result.filePath);
        if (backup) {
          result = {
            ...result,
            filePath: path.basename(result.filePath),
            downloadUrl: `/api/backups/${backup.id}/download`
          };
        }
      }
      sendJson(response, 200, result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'No se pudo completar la operación.';
      const status = message.includes('ACCESO DENEGADO') ? 423 : 400;
      sendJson(response, status, { message });
    }
    return;
  }

  if (pathname.startsWith('/api/')) {
    sendJson(response, 404, { message: 'Ruta API no encontrada.' });
    return;
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    sendJson(response, 405, { message: 'Método no permitido.' });
    return;
  }
  serveStaticFile(request, response, staticRoot, pathname);
}

export async function startWebServer(staticRoot = path.resolve(process.cwd(), 'dist')) {
  const webPassword = process.env.RAINER_WEB_PASSWORD || '';
  if (webPassword.length < 12 || webPassword.length > 128) {
    throw new Error('Configura RAINER_WEB_PASSWORD con una longitud de 12 a 128 caracteres para habilitar la web.');
  }
  webPasswordSalt = randomBytes(16);
  webPasswordHash = scryptSync(webPassword, webPasswordSalt, 64);

  const certificatePath = process.env.RAINER_WEB_TLS_CERT_FILE;
  const keyPath = process.env.RAINER_WEB_TLS_KEY_FILE;
  if (Boolean(certificatePath) !== Boolean(keyPath)) {
    throw new Error('Configura RAINER_WEB_TLS_CERT_FILE y RAINER_WEB_TLS_KEY_FILE juntos.');
  }

  const secure = Boolean(certificatePath && keyPath);
  const port = Number(process.env.RAINER_WEB_PORT || 4173);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('RAINER_WEB_PORT debe ser un puerto válido entre 1 y 65535.');
  }

  const handler = requestHandler(secure, staticRoot);
  let server: Server;
  if (secure) {
    server = createHttpsServer({
      cert: fs.readFileSync(certificatePath!),
      key: fs.readFileSync(keyPath!)
    }, handler);
  } else {
    server = createHttpServer(handler);
  }

  const host = secure ? '0.0.0.0' : '127.0.0.1';
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });

  console.log(`[Web] Interfaz disponible en ${secure ? 'https' : 'http'}://${host}:${port}${secure ? '' : ' (solo local; TLS requerido para LAN)'}`);
  return server;
}