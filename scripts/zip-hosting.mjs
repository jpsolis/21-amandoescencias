/**
 * Comprime el CONTENIDO de deploy-hosting/ en deploy-hosting.zip (incluye los .htaccess ocultos),
 * listo para "Cargar" y "Extraer" en la carpeta del subdominio desde el Administrador de archivos de cPanel.
 * Usa tar (incluido en Windows 10+, macOS y Linux), que guarda las rutas con "/" como espera el hosting.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'deploy-hosting');
const zip = join(root, 'deploy-hosting.zip');
if (!existsSync(join(src, 'index.html'))) {
  console.error('No existe deploy-hosting/. Ejecuta primero: npm run build:hosting');
  process.exit(1);
}
rmSync(zip, { force: true });
const entries = readdirSync(src); // incluye archivos ocultos como .htaccess
const tar = process.platform === 'win32' ? join(process.env.SystemRoot || 'C:\Windows', 'System32', 'tar.exe') : 'tar';
execFileSync(tar, ['-a', '-c', '-f', zip, '-C', src, ...entries], { stdio: 'inherit' });
console.log(`Creado deploy-hosting.zip (${(statSync(zip).size / 1024).toFixed(0)} KB) con: ${entries.join(', ')}`);
