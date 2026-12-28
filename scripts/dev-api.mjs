/**
 * Backend LOCAL para desarrollar con `ng serve` (solo en tu computador).
 *
 *   npm run dev:api      → base MariaDB local (puerto 3307) + API PHP (http://127.0.0.1:8088)
 *   npm start            → en otra terminal; ng serve reenvía /api y /uploads a la API (proxy.conf.json)
 *
 * Usa MariaDB y PHP de XAMPP (cambia la carpeta con la variable XAMPP_DIR si no está en C:\xampp).
 * La primera vez crea la base en .dev-db/ (ignorada por git) con el esquema de database/ y, si existe,
 * los datos de database/datos-cloudflare-*.sql. También crea hosting/api/config.php (ignorado por git)
 * con Webpay en ambiente de PRUEBAS (credenciales públicas de Transbank, sin dinero real).
 * Ctrl+C detiene la base y la API.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import net from 'node:net';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const xampp = process.env.XAMPP_DIR || 'C:/xampp';
const bin = (p) => join(xampp, p);
const MYSQLD = bin('mysql/bin/mysqld.exe');
const MYSQL = bin('mysql/bin/mysql.exe');
const INSTALL_DB = bin('mysql/bin/mysql_install_db.exe');
const PHP = bin('php/php.exe');
const DB_PORT = 3307;
const API_PORT = 8088;
const DB_NAME = 'amandoes_db_amandoescencias';
const dataDir = join(root, '.dev-db');
const configFile = join(root, 'hosting/api/config.php');

for (const f of [MYSQLD, MYSQL, PHP]) {
  if (!existsSync(f)) {
    console.error(`No encontré ${f}. Instala XAMPP o indica su carpeta con XAMPP_DIR.`);
    process.exit(1);
  }
}

const portOpen = (port) =>
  new Promise((resolve) => {
    const s = net.connect(port, '127.0.0.1');
    s.once('connect', () => (s.destroy(), resolve(true)));
    s.once('error', () => resolve(false));
  });

if (await portOpen(API_PORT)) {
  console.error(`El puerto ${API_PORT} ya está en uso (¿quedó otra API abierta?). Ciérrala y vuelve a intentar.`);
  process.exit(1);
}

const sql = (input, db = '') => {
  const r = spawnSync(MYSQL, ['-h127.0.0.1', `-P${DB_PORT}`, '-uroot', ...(db ? [db] : [])], {
    input,
    encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error(r.stderr || 'Error de MySQL');
  return r.stdout;
};

// 1) Base de datos
const firstRun = !existsSync(join(dataDir, 'mysql'));
if (firstRun) {
  mkdirSync(dataDir, { recursive: true });
  const r = spawnSync(INSTALL_DB, [`--datadir=${dataDir}`], { encoding: 'utf8' });
  if (r.status !== 0) {
    console.error('No se pudo crear la base local:', r.stderr || r.stdout);
    process.exit(1);
  }
}
const children = [];
const mysqld = spawn(MYSQLD, ['--no-defaults', `--datadir=${dataDir}`, `--port=${DB_PORT}`, '--bind-address=127.0.0.1'], {
  stdio: 'ignore',
});
children.push(mysqld);

let ready = false;
for (let i = 0; i < 40 && !ready; i++) {
  await new Promise((r) => setTimeout(r, 500));
  ready = await portOpen(DB_PORT);
}
if (!ready) {
  console.error(`La base local no respondió en el puerto ${DB_PORT}.`);
  mysqld.kill();
  process.exit(1);
}

const exists = sql(`SHOW DATABASES LIKE '${DB_NAME}'`).includes(DB_NAME);
if (!exists) {
  console.log('Creando la base local con el esquema y los productos…');
  sql(`CREATE DATABASE \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  sql(readFileSync(join(root, 'database/db_amandoescencias.sql'), 'utf8'));
  const dump = readdirSync(join(root, 'database'))
    .filter((f) => /^datos-cloudflare-.*\.sql$/.test(f))
    .sort()
    .pop();
  if (dump) {
    sql(readFileSync(join(root, 'database', dump), 'utf8'));
    console.log(`Datos cargados desde database/${dump}.`);
  }
} else if (!sql(`SHOW TABLES LIKE 'cursos'`, DB_NAME).includes('cursos')) {
  // Base local creada antes de los cursos: aplicar su migración una vez.
  sql(readFileSync(join(root, 'database/2026-12-11_cursos.sql'), 'utf8'), DB_NAME);
  console.log('Migración de cursos aplicada a la base local.');
}
if (!sql(`SHOW TABLES LIKE 'vitrina_packs'`, DB_NAME).includes('vitrina_packs')) {
  // Base local creada antes de la vitrina de Packs: aplicar su migración una vez.
  sql(readFileSync(join(root, 'database/2026-12-15_vitrina_packs.sql'), 'utf8'), DB_NAME);
  console.log('Migración de la vitrina de Packs aplicada a la base local.');
}
if (!sql(`SHOW COLUMNS FROM products LIKE 'aroma_slots'`, DB_NAME).includes('aroma_slots')) {
  // Base local creada antes de los aromas por pack: aplicar su migración una vez.
  sql(readFileSync(join(root, 'database/2026-12-16_aromas_por_pack.sql'), 'utf8'), DB_NAME);
  console.log('Migración de aromas por pack aplicada a la base local.');
}
if (!sql(`SHOW COLUMNS FROM vitrina_packs LIKE 'sort_order'`, DB_NAME).includes('sort_order')) {
  // Base local creada con una sola vitrina de Packs: aplicar la migración de varios packs una vez.
  sql(readFileSync(join(root, 'database/2026-12-17_varios_packs.sql'), 'utf8'), DB_NAME);
  console.log('Migración de varios packs aplicada a la base local.');
} else if (!sql(`SHOW COLUMNS FROM vitrina_packs LIKE 'product_id'`, DB_NAME).includes('product_id')) {
  // Base local con la primera versión de esa migración (sin el producto enlazado).
  sql(`ALTER TABLE vitrina_packs ADD COLUMN product_id VARCHAR(60) NULL DEFAULT NULL COMMENT 'Producto de la tienda que se agrega al carro' AFTER active`, DB_NAME);
  console.log('Columna product_id agregada a vitrina_packs en la base local.');
}

if (!sql(`SHOW COLUMNS FROM orders LIKE 'rut'`, DB_NAME).includes('rut')) {
  sql(readFileSync(join(root, 'database/2026-12-18_rut_pedidos.sql'), 'utf8'), DB_NAME);
  console.log('Migración del RUT en pedidos aplicada a la base local.');
}
if (!sql(`SHOW COLUMNS FROM orders LIKE 'dispatched_at'`, DB_NAME).includes('dispatched_at')) {
  sql(readFileSync(join(root, 'database/2026-12-19_despacho_pedidos.sql'), 'utf8'), DB_NAME);
  console.log('Migración del despacho de pedidos aplicada a la base local.');
}
if (!sql(`SHOW COLUMNS FROM orders LIKE 'delivery_fee'`, DB_NAME).includes('delivery_fee')) {
  sql(readFileSync(join(root, 'database/2026-12-24_despacho_local.sql'), 'utf8'), DB_NAME);
  console.log('Migración del despacho en Rancagua y Machalí aplicada a la base local.');
}
if (!sql(`SHOW TABLES LIKE 'servicios'`, DB_NAME).includes('servicios')) {
  sql(readFileSync(join(root, 'database/2026-12-27_servicios.sql'), 'utf8'), DB_NAME);
  console.log('Migración de servicios aplicada a la base local.');
}
if (!sql(`SHOW TABLES LIKE 'admin_credenciales'`, DB_NAME).includes('admin_credenciales')) {
  sql(readFileSync(join(root, 'database/2026-12-27_cambiar_contrasena.sql'), 'utf8'), DB_NAME);
  console.log('Migración del cambio de contraseña aplicada a la base local.');
}
if (!sql(`SHOW TABLES LIKE 'portada'`, DB_NAME).includes('portada')) {
  sql(readFileSync(join(root, 'database/2026-12-28_portada.sql'), 'utf8'), DB_NAME);
  console.log('Migración de la portada aplicada a la base local.');
}
if (!sql(`SHOW TABLES LIKE 'novedades'`, DB_NAME).includes('novedades')) {
  sql(readFileSync(join(root, 'database/2026-12-28_novedades_y_precio_por_mayor.sql'), 'utf8'), DB_NAME);
  console.log('Migración de novedades y precio por mayor aplicada a la base local.');
}

// 2) Configuración local de la API (solo si no existe)
if (!existsSync(configFile)) {
  writeFileSync(
    configFile,
    `<?php
// Configuración LOCAL (generada por scripts/dev-api.mjs; ignorada por git). No subir al hosting.
return [
    'site_url' => '', // vacío: se usa la dirección por la que se entró (localhost:4200, 4300…)
    'db' => ['host' => '127.0.0.1', 'port' => ${DB_PORT}, 'name' => '${DB_NAME}', 'user' => 'root', 'password' => ''],
    'admin_user' => '',
    'admin_password_hash' => '',
    'session_secret' => '${randomBytes(32).toString('hex')}',
    'payment_providers' => ['transbank', 'mercadopago'],
    // Para probar Mercado Pago: Access Token de un usuario de prueba y 'mp_test' => true.
    'mp_access_token' => '',
    'tbk_environment' => 'integration',
];
`,
  );
  console.log('Creado hosting/api/config.php (Webpay en ambiente de pruebas).');
}

// 3) API PHP
const php = spawn(PHP, ['-S', `127.0.0.1:${API_PORT}`, '-t', 'hosting', 'hosting/dev-router.php'], {
  cwd: root,
  stdio: ['ignore', 'ignore', 'inherit'],
  env: { ...process.env, AMANDO_NO_MAIL: '1' }, // en desarrollo no se envían correos al negocio
});
children.push(php);

console.log(`\nAPI local lista en http://127.0.0.1:${API_PORT}  (base MariaDB en el puerto ${DB_PORT})`);
console.log('En otra terminal ejecuta:  npm start   y abre http://localhost:4200');
console.log('Pago de prueba: tarjeta 4051 8856 0044 6623, CVV 123; RUT 11.111.111-1, clave 123.');
console.log('Ctrl+C para detener.\n');

const stop = () => {
  for (const c of children) c.kill();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
php.on('exit', (code) => {
  console.error(`La API PHP se detuvo (código ${code}).`);
  stop();
});
