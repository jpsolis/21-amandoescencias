/**
 * Arma la carpeta deploy-hosting/ lista para subir a public_html (www.amandoesencias.cl, cPanel):
 *   - la página Angular compilada (dist/21-amandoescencias/browser)
 *   - la API PHP (hosting/api) y las reglas .htaccess
 *   - la carpeta uploads/productos para las imágenes subidas desde la intranet
 * y deploy-tienda/ con el .htaccess que redirige el subdominio tienda.amandoesencias.cl a www.
 *
 * Uso: npm run build:hosting          (compila y arma)
 *      node scripts/build-hosting.mjs --dev   (incluye dev-router.php para pruebas locales)
 */
import { cpSync, existsSync, mkdirSync, rmSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const browser = join(root, 'dist', '21-amandoescencias', 'browser');
const hosting = join(root, 'hosting');
const out = join(root, 'deploy-hosting');
const outTienda = join(root, 'deploy-tienda');
const dev = process.argv.includes('--dev');

if (!existsSync(join(browser, 'index.html')) || !existsSync(join(browser, 'index.csr.html'))) {
  console.error('Falta la compilación de Angular. Ejecuta primero: npm run build');
  process.exit(1);
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// 1. Página compilada
cpSync(browser, out, { recursive: true });

// 2. API PHP y reglas del servidor (sin la configuración local ni el router de desarrollo)
cpSync(hosting, out, {
  recursive: true,
  filter: (src) => {
    const name = src.split(/[\\/]/).pop();
    if (name === 'config.php' || name === 'INSTALACION.md') return false;
    if (name === 'dev-router.php') return dev;
    // Imágenes subidas en pruebas locales: nunca van al hosting (allá están las reales).
    if (/[\\/]uploads[\\/]productos[\\/].+/.test(src)) return false;
    // Registros locales de pagos.
    if (/\.log(\.1)?$/.test(name)) return false;
    return true;
  },
});

// Manual de usuario: se ve desde la intranet (api/lib no es accesible desde la web)
cpSync(join(root, 'docs', 'Manual de usuario - Amando Esencias.pdf'), join(out, 'api', 'lib', 'manual.pdf'));

// 3. Carpeta de imágenes subidas
mkdirSync(join(out, 'uploads', 'productos'), { recursive: true });

// 4. Subdominio antiguo (tienda.amandoesencias.cl): solo su .htaccess de redirección
rmSync(outTienda, { recursive: true, force: true });
cpSync(join(root, 'hosting-tienda'), outTienda, { recursive: true });

// Resumen
const count = (dir) =>
  readdirSync(dir).reduce((n, f) => n + (statSync(join(dir, f)).isDirectory() ? count(join(dir, f)) : 1), 0);
console.log(`deploy-hosting/ listo: ${count(out)} archivos${dev ? ' (incluye dev-router.php)' : ''}.`);
console.log('Sube TODO su contenido (incluidos los archivos .htaccess) a public_html.');
console.log('deploy-tienda/ listo: .htaccess para la carpeta public_html/tienda (redirección a www).');
