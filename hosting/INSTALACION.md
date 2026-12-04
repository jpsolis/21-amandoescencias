# Instalación de la tienda en el hosting (cPanel + PHP + MySQL)

La tienda queda en un **subdominio** (por ejemplo `tienda.amandoesencias.cl`), sin tocar el WordPress actual de `amandoesencias.cl`.

## Requisitos del hosting
- PHP 7.4 o superior (recomendado 8.1+) con las extensiones `pdo_mysql`, `mbstring`, `json` y `curl` (vienen activas en cPanel).
- Apache con `.htaccess` (`mod_rewrite`). Es lo estándar en cPanel.
- La base `amandoes_db_amandoescencias` ya creada e importada con `database/db_amandoescencias.sql`.

## 1. Generar la carpeta a subir (en tu computador)
```
npm run build:hosting
```
Crea `deploy-hosting/` con la página compilada, la API PHP (`api/`), la carpeta `uploads/` y los `.htaccess`.

## 2. Crear el subdominio
cPanel → **Dominios** (o *Subdominios*) → crear `tienda.amandoesencias.cl`.
Anota su carpeta raíz (ej: `/home/amandoes/tienda.amandoesencias.cl`).
Activa el certificado SSL (cPanel → **SSL/TLS Status** → *Run AutoSSL*) y, en **Dominios**, *Force HTTPS Redirect*.

## 3. Usuario de la base de datos
cPanel → **Bases de datos MySQL**:
1. Crea un usuario (ej: `amandoes_tienda`) con una contraseña segura.
2. *Agregar usuario a la base de datos* → `amandoes_db_amandoescencias` → **Todos los privilegios**.

## 4. Subir los archivos
cPanel → **Administrador de archivos** → carpeta del subdominio → sube TODO el contenido de `deploy-hosting/`
(conviene subirlo comprimido en .zip y usar *Extraer*). Activa *Mostrar archivos ocultos* para verificar que estén los `.htaccess`.

## 5. Configuración (claves)
1. Copia `api/config.example.php` y guárdalo como **`amandoesencias-config.php` en la carpeta de arriba** del subdominio
   (ej: `/home/amandoes/amandoesencias-config.php`). Así queda fuera del alcance de la web.
2. Edítalo y completa:
   - `site_url`: `https://tienda.amandoesencias.cl`
   - `db`: usuario y contraseña del paso 3.
   - `admin_user`: el usuario de la intranet.
   - `admin_password_hash`: genera el hash de la contraseña en tu computador (XAMPP trae PHP):
     ```
     C:\xampp\php\php.exe -r "echo password_hash('TU_CONTRASEÑA', PASSWORD_DEFAULT), PHP_EOL;"
     ```
   - `session_secret`:
     ```
     C:\xampp\php\php.exe -r "echo bin2hex(random_bytes(32)), PHP_EOL;"
     ```
   - `mp_access_token` / `mp_webhook_secret`: credenciales de Mercado Pago (opcional por ahora).

## 6. Probar
- `https://tienda.amandoesencias.cl` → la tienda muestra los productos.
- `https://tienda.amandoesencias.cl/intranet` → login con el usuario del paso 5.
- `https://tienda.amandoesencias.cl/api/catalog` → responde con los productos en JSON.

## Mercado Pago
Webhook (Tus integraciones → Webhooks → evento *Pagos*):
`https://tienda.amandoesencias.cl/api/webhooks/mercadopago`

## Actualizar la tienda más adelante
1. `npm run build:hosting`
2. Sube de nuevo el contenido de `deploy-hosting/` **sin borrar** la carpeta `uploads/productos` del hosting
   (ahí están las fotos subidas desde la intranet).

## Copiar datos desde Cloudflare (si hubo cambios allá)
```
npm run export:d1-mysql
```
Genera `database/datos-cloudflare-AAAA-MM-DD.sql` para importar en phpMyAdmin (reemplaza productos y aromas y agrega pedidos).
