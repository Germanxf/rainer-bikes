import fs from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import { getDb, getDatabasePath } from '../db/connection';
import { getLocalDateString } from '../utils/money';
import { app } from 'electron';

export class BackupService {
  static getBackupDirectory(): string {
    const db: any = getDb();
    const setting = db.prepare("SELECT value FROM business_settings WHERE key = 'backup_folder_path'").get();
    
    if (setting?.value && fs.existsSync(setting.value)) {
      return setting.value;
    }

    // Carpeta por defecto
    const baseDir = app && app.isPackaged 
      ? path.join(app.getPath('userData'), 'backups')
      : path.resolve(process.cwd(), 'backups');

    if (!fs.existsSync(baseDir)) {
      fs.mkdirSync(baseDir, { recursive: true });
    }
    return baseDir;
  }

  static getSecondaryBackupDirectory(): string | null {
    try {
      const db: any = getDb();
      const setting = db.prepare("SELECT value FROM business_settings WHERE key = 'backup_folder_secondary'").get();
      if (setting?.value && fs.existsSync(setting.value)) {
        return setting.value;
      }
    } catch {}
    return null;
  }

  static async createBackup(type: 'MANUAL' | 'AUTOMATIC' = 'MANUAL'): Promise<{ filePath: string; sizeBytes: number; secondaryCopied: boolean }> {
    const db = getDb();
    const backupDir = this.getBackupDirectory();
    
    // Nombrar con fecha y hora local exacta
    const now = new Date();
    const dateStr = getLocalDateString(now, '');
    const timeStr = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}${String(now.getSeconds()).padStart(2, '0')}`;
    const fileName = `rainerbikes_backup_${dateStr}_${timeStr}.db`;
    const targetPath = path.join(backupDir, fileName);

    // 1. Copia en caliente segura con better-sqlite3
    await db.backup(targetPath);

    const stats = fs.statSync(targetPath);
    const sizeBytes = stats.size;

    // 2. Registrar en base de datos
    db.prepare(`
      INSERT INTO database_backups (file_path, file_size_bytes, backup_type, status)
      VALUES (?, ?, ?, 'SUCCESS')
    `).run(targetPath, sizeBytes, type);

    // 3. Copia a segundo destino (USB / Drive / OneDrive) si está configurado
    let secondaryCopied = false;
    const secondaryDir = this.getSecondaryBackupDirectory();
    if (secondaryDir) {
      try {
        const secondaryPath = path.join(secondaryDir, fileName);
        fs.copyFileSync(targetPath, secondaryPath);
        secondaryCopied = true;
      } catch (err) {
        console.error('[BackupService] Error al copiar a segundo destino:', err);
      }
    }

    // 4. Retención: Conservar los últimos 30 backups y eliminar los más antiguos
    this.cleanOldBackups(backupDir, 30);
    if (secondaryDir) {
      this.cleanOldBackups(secondaryDir, 30);
    }

    return { filePath: targetPath, sizeBytes, secondaryCopied };
  }

  static cleanOldBackups(directory: string, maxKeep = 30) {
    try {
      if (!fs.existsSync(directory)) return;
      const files = fs.readdirSync(directory)
        .filter(f => f.startsWith('rainerbikes_backup_') && f.endsWith('.db'))
        .map(f => ({
          name: f,
          path: path.join(directory, f),
          time: fs.statSync(path.join(directory, f)).mtimeMs
        }))
        .sort((a, b) => b.time - a.time);

      if (files.length > maxKeep) {
        const toDelete = files.slice(maxKeep);
        for (const file of toDelete) {
          try {
            fs.unlinkSync(file.path);
          } catch {}
        }
      }
    } catch (e) {
      console.error('[BackupService] Error en limpieza de retención:', e);
    }
  }

  static checkBackupHealth() {
    const db = getDb();
    const lastBackup: any = db.prepare(`
      SELECT *, datetime(created_at, 'localtime') as created_at_local
      FROM database_backups
      WHERE status = 'SUCCESS'
      ORDER BY created_at DESC
      LIMIT 1
    `).get();

    let isOutdated = false;
    let daysSinceLast = 0;

    if (lastBackup) {
      const lastDate = new Date(lastBackup.created_at);
      const diffMs = Date.now() - lastDate.getTime();
      daysSinceLast = Math.floor(diffMs / (1000 * 60 * 60 * 24));
      if (daysSinceLast >= 3) {
        isOutdated = true;
      }
    } else {
      isOutdated = true;
      daysSinceLast = 99;
    }

    const secondaryDir = this.getSecondaryBackupDirectory();
    const hasSecondary = Boolean(secondaryDir && fs.existsSync(secondaryDir));

    return {
      lastBackup,
      daysSinceLast,
      isOutdated,
      hasSecondary,
      secondaryDir
    };
  }

  static getBackupList() {
    const db = getDb();
    return db.prepare(`
      SELECT *, datetime(created_at, 'localtime') as created_at_local
      FROM database_backups
      ORDER BY created_at DESC
      LIMIT 50
    `).all();
  }

  static async restoreBackup(backupFilePath: string) {
    if (!fs.existsSync(backupFilePath)) {
      throw new Error('El archivo de respaldo seleccionado no existe.');
    }

    // 1. Validar integridad de SQLite con PRAGMA integrity_check
    let testDb: Database.Database | null = null;
    try {
      testDb = new Database(backupFilePath, { readonly: true });
      const check: any = testDb.prepare('PRAGMA integrity_check').get();
      if (!check || check.integrity_check !== 'ok') {
        throw new Error('El archivo de respaldo está dañado o no es una base de datos SQLite íntegra.');
      }

      // Validar tablas esenciales
      const tables: any[] = testDb.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
      const tableNames = new Set(tables.map(t => t.name));
      const required = ['products', 'categories', 'sales', 'work_orders', 'customers'];
      for (const req of required) {
        if (!tableNames.has(req)) {
          throw new Error(`El archivo de respaldo carece de la tabla requerida "${req}".`);
        }
      }
    } finally {
      if (testDb) testDb.close();
    }

    // 2. Hacer backup de seguridad del estado actual antes de sobrescribir
    await this.createBackup('MANUAL');

    // 3. Cerrar conexión actual y eliminar archivos auxiliares WAL
    const currentDbPath = getDatabasePath();
    const db = getDb();
    db.close();

    const walPath = `${currentDbPath}-wal`;
    const shmPath = `${currentDbPath}-shm`;
    if (fs.existsSync(walPath)) {
      try { fs.unlinkSync(walPath); } catch {}
    }
    if (fs.existsSync(shmPath)) {
      try { fs.unlinkSync(shmPath); } catch {}
    }

    // 4. Copiar archivo de respaldo sobre la base de datos activa
    fs.copyFileSync(backupFilePath, currentDbPath);

    // 5. Reiniciar app si estamos en Electron
    if (app && app.relaunch) {
      setTimeout(() => {
        app.relaunch();
        app.exit(0);
      }, 500);
    }

    return { success: true, message: 'Base de datos restaurada correctamente. Reiniciando...' };
  }
}
