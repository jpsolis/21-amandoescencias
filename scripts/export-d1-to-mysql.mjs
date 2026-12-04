/**
 * Copia los datos actuales de Cloudflare D1 (productos, formatos, aromas y pedidos) a un
 * archivo SQL para importar en phpMyAdmin sobre la base amandoes_db_amandoescencias.
 *
 * Uso: node scripts/export-d1-to-mysql.mjs
 * Genera: database/datos-cloudflare-AAAA-MM-DD.sql  (no se sube a git: puede tener datos de clientes)
 *
 * El archivo REEMPLAZA productos, formatos y aromas por los de Cloudflare y agrega los pedidos
 * que aún no existan (no borra pedidos ya registrados en MySQL).
 */
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const DB = 'amando-esencias-pedidos';
const TARGET = 'amandoes_db_amandoescencias';

// Se ejecuta Wrangler con Node directamente (sin shell) para que la consulta SQL llegue intacta en Windows.
const WRANGLER = join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');

function query(sql) {
  const out = execFileSync(process.execPath, [WRANGLER, 'd1', 'execute', DB, '--remote', '--json', '--command', sql], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
    maxBuffer: 50 * 1024 * 1024,
  });
  return JSON.parse(out)[0].results;
}

const q = (v) => (v === null || v === undefined ? 'NULL' : typeof v === 'number' ? String(v) : `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "''")}'`);
/** ISO 8601 (D1) -> DATETIME UTC (MySQL). */
const dt = (iso) => (iso ? q(new Date(iso).toISOString().slice(0, 19).replace('T', ' ')) : 'NULL');

const products = query('SELECT * FROM products ORDER BY sort_order, id');
const variants = query('SELECT * FROM product_variants ORDER BY product_id, sort_order');
const aromas = query('SELECT * FROM aromas ORDER BY sort_order');
const orders = query('SELECT * FROM orders ORDER BY created_at');

const today = new Date().toISOString().slice(0, 10);
const L = [
  `-- Datos copiados desde Cloudflare D1 (${DB}) el ${new Date().toISOString()}`,
  `-- ${products.length} productos · ${variants.length} formatos · ${aromas.length} aromas · ${orders.length} pedidos`,
  '-- Reemplaza productos, formatos y aromas; agrega pedidos que no existan.',
  '',
  `USE \`${TARGET}\`;`,
  'SET NAMES utf8mb4;',
  "SET time_zone = '+00:00';",
  'START TRANSACTION;',
  '',
  'DELETE FROM `product_variants`;',
  'DELETE FROM `products`;',
  'DELETE FROM `aromas`;',
  '',
];

if (products.length) {
  L.push('INSERT INTO `products` (`id`, `name`, `description`, `category`, `image_url`, `aroma_required`, `in_stock`, `active`, `sort_order`, `created_at`, `updated_at`) VALUES');
  L.push(products.map((p) => `  (${q(p.id)}, ${q(p.name)}, ${q(p.description)}, ${q(p.category)}, ${q(p.image_url)}, ${p.aroma_required}, ${p.in_stock}, ${p.active}, ${p.sort_order}, ${dt(p.created_at)}, ${dt(p.updated_at)})`).join(',\n') + ';', '');
}
if (variants.length) {
  L.push('INSERT INTO `product_variants` (`product_id`, `id`, `label`, `price`, `regular_price`, `sort_order`) VALUES');
  L.push(variants.map((v) => `  (${q(v.product_id)}, ${q(v.id)}, ${q(v.label)}, ${v.price}, ${q(v.regular_price)}, ${v.sort_order})`).join(',\n') + ';', '');
}
if (aromas.length) {
  L.push('INSERT INTO `aromas` (`name`, `group_name`, `sort_order`) VALUES');
  L.push(aromas.map((a) => `  (${q(a.name)}, ${q(a.group_name)}, ${a.sort_order})`).join(',\n') + ';', '');
}
if (orders.length) {
  L.push('INSERT IGNORE INTO `orders` (`id`, `created_at`, `updated_at`, `status`, `customer_name`, `email`, `phone`, `delivery_method`, `region`, `comuna`, `address`, `notes`, `items_json`, `total`, `mp_preference_id`, `payment_id`, `payment_status`) VALUES');
  L.push(orders.map((o) => `  (${q(o.id)}, ${dt(o.created_at)}, ${dt(o.updated_at)}, ${q(o.status)}, ${q(o.customer_name)}, ${q(o.email)}, ${q(o.phone)}, ${q(o.delivery_method)}, ${q(o.region)}, ${q(o.comuna)}, ${q(o.address)}, ${q(o.notes)}, ${q(o.items_json)}, ${o.total}, ${q(o.mp_preference_id)}, ${q(o.payment_id)}, ${q(o.payment_status)})`).join(',\n') + ';', '');
}
L.push('COMMIT;', '');

const media = products.filter((p) => String(p.image_url ?? '').startsWith('/media/'));
mkdirSync(join(root, 'database'), { recursive: true });
const file = join(root, 'database', `datos-cloudflare-${today}.sql`);
writeFileSync(file, L.join('\n'));
console.log(`Generado ${file}`);
console.log(`${products.length} productos, ${variants.length} formatos, ${aromas.length} aromas, ${orders.length} pedidos.`);
if (media.length) {
  console.log(`ATENCIÓN: ${media.length} producto(s) usan imágenes subidas a Cloudflare R2 (/media/...). Hay que descargarlas y subirlas de nuevo desde la intranet:`);
  media.forEach((p) => console.log(`  - ${p.id}: ${p.image_url}`));
}
