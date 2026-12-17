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
Anota su carpeta raíz (ej: `/home/amandoes/public_html/tienda`).
Activa el certificado SSL (cPanel → **SSL/TLS Status** → *Run AutoSSL*) y, en **Dominios**, *Force HTTPS Redirect*.

## 3. Usuario de la base de datos
cPanel → **Bases de datos MySQL**:
1. Crea un usuario (ej: `amandoes_tienda`) con una contraseña segura.
2. *Agregar usuario a la base de datos* → `amandoes_db_amandoescencias` → **Todos los privilegios**.

## 4. Subir los archivos
Genera el zip con `npm run zip:hosting` (crea `deploy-hosting.zip` con el contenido de `deploy-hosting/`, incluidos los `.htaccess`).
cPanel → **Administrador de archivos** → carpeta del subdominio (ej: `public_html/tienda`) → **Cargar** el zip → clic derecho → **Extraer** → borra el zip.
Activa *Configuración → Mostrar archivos ocultos* para verificar que estén los `.htaccess`.

> La tienda debe abrirse por el subdominio (`https://tienda.amandoesencias.cl`), no como `amandoesencias.cl/tienda`:
> la aplicación usa rutas desde la raíz del sitio (`/api`, `/img`, `/intranet`).

## 5. Configuración (claves)
1. Copia `api/config.example.php` y guárdalo como **`amandoesencias-config.php` en tu carpeta de usuario, fuera de `public_html`**
   (ej: `/home/amandoes/amandoesencias-config.php` si la tienda está en `/home/amandoes/public_html/tienda`).
   Así queda fuera del alcance de la web; la API lo busca automáticamente en las carpetas superiores.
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
   - `payment_providers`: pasarelas que se ofrecen al comprador, ej. `['transbank', 'mercadopago']`
     (la primera queda preseleccionada). Solo aparecen las que tienen sus credenciales completas.
   - `tbk_environment`: `'integration'` = pruebas sin dinero real (usa las credenciales públicas de
     Transbank si los dos campos siguientes quedan vacíos); `'production'` = cobros reales.
   - `tbk_commerce_code` / `tbk_api_key_secret`: código de comercio y llave secreta de Webpay Plus
     (solo para producción). La llave secreta se pega **solo** en este archivo, nunca en chats ni en git.
   - `mp_access_token` / `mp_webhook_secret`: credenciales de Mercado Pago. `mp_test` en `true`
     mientras se usen credenciales de usuarios de prueba.

## 6. Probar
- `https://tienda.amandoesencias.cl` → la tienda muestra los productos.
- `https://tienda.amandoesencias.cl/intranet` → login con el usuario del paso 5.
- `https://tienda.amandoesencias.cl/api/catalog` → responde con los productos en JSON.

## Transbank Webpay Plus
- Retorno de Webpay (lo envía la tienda en cada pago, no hay que configurarlo en Transbank):
  `https://tienda.amandoesencias.cl/api/webpay/retorno`
- **Actualizar la base de datos una sola vez** (si se creó antes del 08-12-2026): en phpMyAdmin →
  base `amandoes_db_amandoescencias` → pestaña SQL → ejecutar `database/2026-12-08_transbank.sql`.
  Agrega el número de pedido correlativo (AE-00000001…) y los datos del pago Webpay. No borra datos.
- Prueba en ambiente de integración: tarjeta Visa `4051 8856 0044 6623`, vencimiento cualquiera futuro,
  CVV `123`; en el banco simulado RUT `11.111.111-1`, clave `123`.
- Paso a producción: `tbk_environment` → `'production'` + código de comercio y llave secreta reales.
  Transbank pide una compra real de validación (ej. producto de $50).

## Mercado Pago
1. En Mercado Pago Developers → *Tus integraciones*, crear una aplicación *Checkout Pro*.
2. Webhook (*Webhooks* → evento *Pagos*): `https://tienda.amandoesencias.cl/api/webhooks/mercadopago`.
   Copiar la *clave secreta* que se genera en `mp_webhook_secret`.
3. Pruebas: crear usuarios de prueba (vendedor y comprador), poner el Access Token del vendedor de
   prueba en `mp_access_token` con `'mp_test' => true`, y pagar con la cuenta del comprador de prueba.
4. Producción: Access Token de producción del negocio y `'mp_test' => false`.

## Cursos y talleres
- **Actualizar la base de datos una sola vez** (si se creó antes del 11-12-2026): en phpMyAdmin →
  base `amandoes_db_amandoescencias` → pestaña SQL → ejecutar `database/2026-12-11_cursos.sql`.
  Crea la tabla `cursos` y agrega a `orders` el curso y los cupos de cada inscripción. No borra datos.
  Si aparece el error #1050 o #1060, ya estaba aplicada.
- Se administran en la intranet → *Mantenedor de Cursos* (tabla `cursos`): título, descripción, fecha, horas, lugar, valor por persona
  (mínimo $50), nota del valor, cupos, imagen y visible/oculto.
- En la página se muestran los cursos visibles que aún no empiezan. Cada alumno compra de 1 a 10 cupos y
  paga con Webpay o Mercado Pago. Un cupo queda reservado 20 minutos mientras se paga.
- *Inscritos* muestra a quienes pagaron (y a quien está pagando en ese momento) con correo y teléfono.
- Un curso con inscritos pagados no se puede eliminar (se oculta) ni bajar sus cupos bajo lo vendido.

## Vitrina de Packs
- **Actualizar la base de datos una sola vez** (si se creó antes del 15-12-2026): en phpMyAdmin →
  base `amandoes_db_amandoescencias` → pestaña SQL → ejecutar `database/2026-12-15_vitrina_packs.sql`.
  Crea la tabla `vitrina_packs`. No borra datos. Si aparece el error #1050, ya estaba aplicada.
  Mientras no se aplique, la página funciona igual, pero sin la sección Packs.
- Se administra en la intranet → *Administrador de imágenes* → pestaña **Packs**: imagen principal,
  3 imágenes secundarias (carrusel), título, descripción, precio opcional con nota y visible/oculto.
- En la página aparece después de *Ofertas*, con su enlace "Packs" en la barra y en el menú, solo si está
  visible y tiene imagen principal. El botón lleva a la tienda filtrada en la categoría Packs.

## Aromas por pack
- **Actualizar la base de datos una sola vez** (si se creó antes del 16-12-2026): en phpMyAdmin →
  base `amandoes_db_amandoescencias` → pestaña SQL → ejecutar `database/2026-12-16_aromas_por_pack.sql`.
  Agrega la columna `aroma_slots` a `products` y carga los componentes de los 4 packs actuales.
  No borra datos. Si aparece el error #1060, ya estaba aplicada. Mientras no se aplique, los packs se
  agregan al carro sin elegir aromas (como antes).
- Se administra en la intranet → *Administrador de imágenes* → editar un producto de categoría Packs →
  **Componentes con aroma** (ej: "Home spray 250 ml" tres veces para el Trío). Máximo 10 por pack.
- En la tienda y en Ofertas, el botón del pack dice "Elegir aromas" y abre una ventana con un selector por
  componente (lista común de aromas; se pueden repetir). El servidor valida los aromas al pagar, y quedan
  en el título del ítem que se ve en Mercado Pago y en `orders.items_json` (cualquier pasarela).

## Actualizar la tienda más adelante
1. `npm run build:hosting`
2. Sube de nuevo el contenido de `deploy-hosting/` **sin borrar** la carpeta `uploads/productos` del hosting
   (ahí están las fotos subidas desde la intranet).

## Copiar datos desde Cloudflare (si hubo cambios allá)
```
npm run export:d1-mysql
```
Genera `database/datos-cloudflare-AAAA-MM-DD.sql` para importar en phpMyAdmin (reemplaza productos y aromas y agrega pedidos).
