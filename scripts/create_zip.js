import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const projectRoot = path.resolve(__dirname, '..');
const downloadsDir = 'C:\\Users\\LENOVO\\Downloads';
const tempDir = path.join(process.env.TEMP || 'C:\\Users\\LENOVO\\AppData\\Local\\Temp', 'RainerBikes_Export_' + Date.now());
const zipOutput = path.join(downloadsDir, 'RainerBikes_Software.zip');

const excludeList = [
  'node_modules',
  '.git',
  '.gemini',
  'dist',
  'dist-electron',
  'data',
  '.DS_Store'
];

function copyFolderRecursiveSync(source, target) {
  if (!fs.existsSync(target)) {
    fs.mkdirSync(target, { recursive: true });
  }

  const files = fs.readdirSync(source);
  files.forEach((file) => {
    if (excludeList.includes(file)) return;
    const curSource = path.join(source, file);
    const curTarget = path.join(target, file);

    if (fs.lstatSync(curSource).isDirectory()) {
      copyFolderRecursiveSync(curSource, curTarget);
    } else {
      fs.copyFileSync(curSource, curTarget);
    }
  });
}

try {
  console.log('Preparando copia limpia del código fuente...');
  copyFolderRecursiveSync(projectRoot, tempDir);

  if (fs.existsSync(zipOutput)) {
    fs.unlinkSync(zipOutput);
  }

  console.log('Generando archivo ZIP en Descargas...');
  execSync(`powershell -NoProfile -Command "Compress-Archive -Path '${tempDir}\\*' -DestinationPath '${zipOutput}' -CompressionLevel Optimal"`, { stdio: 'inherit' });

  // Cleanup temp dir
  fs.rmSync(tempDir, { recursive: true, force: true });

  const stats = fs.statSync(zipOutput);
  const sizeMB = (stats.size / (1024 * 1024)).toFixed(2);
  console.log(`¡ZIP CREADO EXITOSAMENTE! -> ${zipOutput} (${sizeMB} MB)`);
} catch (error) {
  console.error('Error al crear ZIP:', error);
}
