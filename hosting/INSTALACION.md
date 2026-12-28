# Instalación de la tienda en el hosting (cPanel + PHP + MySQL)

El sitio vive en **`https://www.amandoesencias.cl`** (carpeta `public_html`). Hasta diciembre de 2026 estuvo en el
subdominio `tienda.amandoesencias.cl` (carpeta `public_html/tienda`): para el cambio ver
**[Traslado a www.amandoesencias.cl](#traslado-a-wwwamandoesenciascl)**. Los pasos 2 a 6 describen la instalación
original en el subdominio.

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
- En la página se muestran todos los cursos visibles; los que ya empezaron aparecen al final como
  "Realizado", sin inscripción. Cada alumno compra de 1 a 10 cupos y
  paga con Webpay o Mercado Pago. Un cupo queda reservado 20 minutos mientras se paga.
- *Inscritos* muestra a quienes pagaron (y a quien está pagando en ese momento) con correo y teléfono.
- Un curso con inscritos pagados no se puede eliminar (se oculta) ni bajar sus cupos bajo lo vendido.

## Servicios (sección "Productos y servicios")
- **Actualizar la base de datos una sola vez** (si se creó antes del 27-12-2026): en phpMyAdmin →
  base `amandoes_db_amandoescencias` → pestaña SQL → ejecutar `database/2026-12-27_servicios.sql`.
  Crea la tabla `servicios` con las seis tarjetas que ya mostraba la página. No toca otras tablas.
  Si aparece el error #1050, ya estaba aplicada. Mientras no se aplique, la página muestra los textos
  fijos de antes y el mantenedor avisa que falta la tabla.
- Se administran en la intranet → *Mantenedor de Servicios*: título, descripción, precio (texto libre),
  imagen o ícono, visible/oculto y orden. Son informativas: "Consultar" abre WhatsApp y sus precios no
  se conectan con los de la tienda. Máximo 50.

## Novedades (popup de inicio) y precio por mayor
- **Actualizar la base de datos una sola vez** (si se creó antes del 28-12-2026): en phpMyAdmin →
  base `amandoes_db_amandoescencias` → pestaña SQL → ejecutar
  `database/2026-12-28_novedades_y_precio_por_mayor.sql`. Crea la tabla `novedades`, agrega las columnas
  `price_tiers` y `max_qty` a `product_variants` y crea el producto "Perfume para telas por mayor". Si aparece
  el error #1050, ya estaba aplicada. Mientras no se aplique, la página funciona igual que antes.
- **Novedades** (intranet → *Novedades*): promociones y noticias en un solo popup, máximo 5 visibles o programadas.
  Las fechas son días completos en hora de Chile. Cada visitante lo ve una vez al día, y otra vez si se
  publica o cambia una novedad. No se abre al volver de un pago.
- **Precio por cantidad** (intranet → *Productos* → Editar → Formatos y precios): cada formato puede tener hasta
  5 precios según la cantidad y un máximo por compra (sin definir, 20). Los distintos aromas del mismo formato
  se suman, tanto para el precio como para el máximo por compra. El servidor recalcula siempre el cobro.

## Portada (foto principal de la página)
- **Actualizar la base de datos una sola vez** (si se creó antes del 28-12-2026): en phpMyAdmin →
  base `amandoes_db_amandoescencias` → pestaña SQL → ejecutar `database/2026-12-28_portada.sql`.
  Crea la tabla `portada`, vacía. Si aparece el error #1050, ya estaba aplicada. Mientras no se aplique,
  la página muestra la foto original y la intranet avisa que falta la tabla.
- Se administra en la intranet → *Portada*: foto, título y frase del cartelito (sin ambos, no se muestra).
- La imagen que aparece al compartir el sitio en redes (`og:image`) sigue siendo `/img/hero.webp`.

## Vitrina de Packs
- **Actualizar la base de datos una sola vez** (si se creó antes del 15-12-2026): en phpMyAdmin →
  base `amandoes_db_amandoescencias` → pestaña SQL → ejecutar `database/2026-12-15_vitrina_packs.sql`.
  Crea la tabla `vitrina_packs`. No borra datos. Si aparece el error #1050, ya estaba aplicada.
  Mientras no se aplique, la página funciona igual, pero sin la sección Packs.
- **Varios packs — actualizar la base de datos una sola vez** (si se creó antes del 17-12-2026): en
  phpMyAdmin → misma base → pestaña SQL → ejecutar `database/2026-12-17_varios_packs.sql`. Agrega la
  columnas `sort_order` (orden) y `product_id` (producto que se compra) a `vitrina_packs`. No borra
  datos; el pack actual queda como el primero.
  Si aparece el error #1060, ya estaba aplicada. Mientras no se aplique, se puede editar el pack
  existente, pero no crear, eliminar, ordenar ni enlazar packs a productos.
- Se administra en la intranet → *Administrador de imágenes* → pestaña **Packs**: lista de packs con
  **Nuevo pack**, flechas para ordenar y **Editar**. Cada pack tiene imagen principal, hasta
  3 imágenes secundarias (carrusel), título, descripción, precio opcional con nota y visible/oculto;
  desde su edición se puede **Eliminar pack** (borra también sus fotos). Máximo 50 packs.
- En la página aparece después de *Ofertas*, con su enlace "Packs" en la barra y en el menú, si hay al
  menos un pack visible con imagen principal y título. Los packs se muestran uno bajo otro en el orden
  de la lista, alternando el lado de la imagen. Un pack con una sola foto se muestra sin carrusel.
- **Comprar desde la sección Packs:** un pack con **Precio del pack** muestra el botón **Agregar al carro**
  y se compra tal cual, con ese precio (caja con productos predeterminados, siempre disponible mientras esté
  visible). Internamente se publica en el catálogo como `vitrina-pack-{id}`: no aparece en la Tienda ni en
  Ofertas, y el servidor lo valida y cobra como cualquier producto. Sin precio, solo se muestra
  "Ver packs en la tienda".
- Opcional (*vender un producto de la tienda en lugar del pack*): si se enlaza un producto de la pestaña
  Productos, la tarjeta usa su precio (con oferta), stock y aromas a elección en vez del precio del pack.
  Si ese producto está agotado, aparece "Agotado"; si está oculto, se vuelve al precio del pack.
## Aromas por pack
- **Actualizar la base de datos una sola vez** (si se creó antes del 16-12-2026): en phpMyAdmin →
  base `amandoes_db_amandoescencias` → pestaña SQL → ejecutar `database/2026-12-16_aromas_por_pack.sql`.
  Agrega la columna `aroma_slots` a `products` y carga los componentes de los 4 packs actuales.
  No borra datos. Si aparece el error #1060, ya estaba aplicada. Mientras no se aplique, los packs se
  agregan al carro sin elegir aromas (como antes).
- Se administra en la intranet → *Administrador de imágenes* → editar un producto de categoría Packs →
  **Aromas del pack**:
  - Marcada **"El cliente elige los aromas de este pack"**: se escriben los componentes con aroma (ej:
    "Home spray 250 ml" tres veces para el Trío; máximo 10) y el cliente elige uno por cada componente.
  - Desmarcada: el pack se agrega directo al carro, sin elegir aromas. Al guardar así se borran los
    componentes; si se vuelve a marcar, hay que escribirlos de nuevo.
- En la tienda y en Ofertas, el botón del pack dice "Elegir aromas" y abre una ventana con un selector por
  componente (lista común de aromas; se pueden repetir). El servidor valida los aromas al pagar, y quedan
  en el título del ítem que se ve en Mercado Pago y en `orders.items_json` (cualquier pasarela).

## RUT en los pedidos con envío
- **Actualizar la base de datos una sola vez** (si se creó antes del 18-12-2026): en phpMyAdmin →
  base `amandoes_db_amandoescencias` → pestaña SQL → ejecutar `database/2026-12-18_rut_pedidos.sql`.
  Agrega la columna `rut` a `orders`. No borra datos. Si aparece el error #1060, ya estaba aplicada.
  Mientras no se aplique, la tienda vende igual y el RUT queda al inicio de los comentarios (`notes`).
- Con "Envío a domicilio", el formulario exige RUT (con dígito verificador válido), región, comuna y
  dirección. Con "Retiro en Machalí" no se piden ni se guarda el RUT.

## Despacho en Rancagua y Machalí (con recargo)
- **Actualizar la base de datos una sola vez, antes de subir esta versión** (si se creó antes del 24-12-2026):
  en phpMyAdmin → base `amandoes_db_amandoescencias` → pestaña SQL → ejecutar
  `database/2026-12-24_despacho_local.sql`. Agrega `delivery_fee` a `orders` y el tipo de entrega `local`.
  No borra datos. Si aparece el error #1060, ya estaba aplicada. Mientras no se aplique, la tienda vende
  igual, pero la opción no aparece en el formulario de compra.
- Recargo fijo por pedido: Rancagua $3.000, Machalí $2.000. Se cambia en `LOCAL_DELIVERY_FEES`
  (`api/lib/shop.php`); el formulario toma los valores del servidor.
- Pide comuna y dirección (sin RUT). El recargo se suma al total cobrado y se ve en la confirmación, en
  Pedidos y en el correo de aviso. En Mercado Pago aparece como una línea aparte.

## Pedidos y correo de aviso
- **Actualizar la base de datos una sola vez** (si se creó antes del 19-12-2026): en phpMyAdmin →
  base `amandoes_db_amandoescencias` → pestaña SQL → ejecutar `database/2026-12-19_despacho_pedidos.sql`.
  Agrega `dispatched_at` y `notified_at` a `orders`. No borra datos. Si aparece el error #1060, ya estaba
  aplicada. Mientras no se aplique, los pedidos se ven y el correo se envía, pero no se puede marcar el despacho.
- Intranet → **Pedidos**: *Por despachar* (pagados), *Despachados* y *Sin pago confirmado*. Muestra los datos
  del cliente, la dirección, los productos con sus aromas y el código de pago. Solo un pedido pagado se puede
  marcar como despachado (o entregado, si es retiro), y se puede deshacer. Las inscripciones a cursos no
  aparecen aquí: están en *Mantenedor de Cursos* → *Inscritos*.
- **Correo**: por cada compra o inscripción pagada se envía un aviso a `contacto@amandoesencias.cl`. Para usar
  otra casilla, agregar `'order_notify_email' => 'casilla@amandoesencias.cl',` al archivo de configuración
  (`''` = no enviar). Debe ser una casilla del mismo dominio, porque también se usa como remitente.
  *Responder* le escribe al comprador. Se envía después de confirmar el pago: si falla, la venta no se afecta.
- Cada envío queda en `api/registro-pagos.log`: "Correo de compra enviado" (aceptado por el servidor de correo)
  o "NO ENVIADO". Los avisos que fallan no se reintentan; el pedido igual aparece en la intranet.

## Contraseña de la intranet
- **Actualizar la base de datos una sola vez** (si se creó antes del 27-12-2026): en phpMyAdmin →
  base `amandoes_db_amandoescencias` → pestaña SQL → ejecutar `database/2026-12-27_cambiar_contrasena.sql`.
  Crea la tabla `admin_credenciales`, vacía. Si aparece el error #1050, ya estaba aplicada. Mientras no se
  aplique, se ingresa igual, pero no se puede cambiar la contraseña.
- El usuario la cambia en la intranet → **Cambiar contraseña** (mínimo 10 caracteres; pide la actual). Se guarda
  solo su hash. Desde ese momento la contraseña del archivo de configuración deja de servir y se cierran las
  demás sesiones abiertas.
- **Si la olvidan**: en phpMyAdmin ejecutar `DELETE FROM admin_credenciales;`. Vuelve a valer la contraseña del
  archivo de configuración; después conviene cambiarla otra vez.

## Manual de usuario en la intranet
Intranet → **Manual** muestra `docs/Manual de usuario - Amando Esencias.pdf` en un visor propio (PDF.js), solo con
sesión iniciada. `npm run build:hosting` lo copia a `api/lib/manual.pdf`. Para actualizarlo, reemplaza el PDF de
`docs/` y genera el entregable, o sube el PDF nuevo con el nombre `manual.pdf` a `public_html/api/lib/`. El índice
del visor sale de los títulos del PDF: al exportar desde Word, marca *Opciones → Crear marcadores usando títulos*.

## Traslado a www.amandoesencias.cl
Reemplaza el WordPress/WooCommerce de `amandoesencias.cl` por esta tienda. Hacerlo en un horario de poco tráfico
(toma unos 30 minutos). Archivos: `deploy-hosting.zip` (para `public_html`) y `deploy-tienda.zip` (para
`public_html/tienda`), generados con `npm run build:hosting`.

1. **Respaldo** (cPanel → *Copia de seguridad*): descarga el *respaldo del directorio de inicio* y el de la base
   de datos del WordPress (su nombre está en `public_html/wp-config.php`, línea `DB_NAME`). No borres esa base.
2. **Revisa qué carpetas no son del WordPress**: en cPanel → *Dominios*, anota la carpeta raíz de cada
   subdominio. Esas carpetas (al menos `tienda/`), además de `.well-known/` y `cgi-bin/`, **no se mueven**.
3. **Retira el WordPress**: en el *Administrador de archivos* activa *Mostrar archivos ocultos*.
   - Abre `public_html/.htaccess` (el del WordPress) y busca un bloque que empiece con
     `# php -- BEGIN cPanel-generated handler` y termine con `# php -- END cPanel-generated handler`.
     Si existe, **copia ese bloque** en un bloc de notas: fija la versión de PHP del sitio (y de `tienda/`).
     Haz lo mismo si hay archivos `.user.ini` o `php.ini` en `public_html`: déjalos donde están.
   - Crea la carpeta `/home/amandoes/wordpress-respaldo` (fuera de `public_html`) y mueve ahí todo lo del
     WordPress que está en `public_html`: `wp-admin/`, `wp-content/`, `wp-includes/`, los `wp-*.php`, `index.php`,
     `xmlrpc.php`, `license.txt`, `readme.html`, `.htaccess` y cualquier otro archivo que no sea de la lista del paso 2.
4. **Sube el sitio**: sube `deploy-hosting.zip` a `public_html`, *Extraer* y luego borra el zip.
   Si en el paso 3 copiaste el bloque `cPanel-generated handler`, pégalo al final del nuevo `public_html/.htaccess`
   y confirma en *MultiPHP Manager* que `amandoesencias.cl` usa PHP 8.1 o superior. (Al actualizar la tienda más
   adelante, conserva ese bloque.)
5. **Copia las fotos de la intranet**: copia el contenido de `public_html/tienda/uploads/productos/` a
   `public_html/uploads/productos/` (no lo muevas: el subdominio las sigue usando unos días).
6. **Configuración**: en `/home/amandoes/amandoesencias-config.php` cambia
   `'site_url' => 'https://www.amandoesencias.cl',`. No toques las claves.
7. **Subdominio**: sube `deploy-tienda.zip` a `public_html/tienda`, *Extraer* y acepta reemplazar `.htaccess`.
   Desde ahí `tienda.amandoesencias.cl` redirige a www (con la misma ruta y parámetros), pero su `/api/` sigue
   respondiendo para los pagos de Mercado Pago iniciados antes del cambio.
8. **HTTPS y redirecciones de cPanel**: en *Dominios* deja activo *Force HTTPS Redirect* para `amandoesencias.cl`.
   En *Redireccionamientos* elimina cualquier redirección de www hacia la versión sin www (la nueva dirección
   principal es con www; el `.htaccess` ya redirige `amandoesencias.cl` → `www`).
9. **Mercado Pago** (lo hace el titular de la cuenta): en *Tus integraciones* → la aplicación de la tienda →
   *Webhooks*, cambiar la URL a `https://www.amandoesencias.cl/api/webhooks/mercadopago` y guardar **sin**
   restablecer la clave secreta. (Los pagos nuevos ya avisan a www, porque la URL va en cada pago.)
10. **Intranet**: entra en `https://www.amandoesencias.cl/intranet` (la sesión del subdominio no sirve en www).
11. **Google** (opcional): en Search Console agrega `https://www.amandoesencias.cl` y envía `sitemap.xml`.

Qué hace el `.htaccess` del sitio con las direcciones del WordPress: el catálogo PDF antiguo redirige a
`/catalogo/Catalogo2025.pdf`; `producto/…`, `categoria-producto/…`, `tienda/`, `carrito/`, `checkout/`, etc. llevan a
la tienda (`/#tienda`); `contact-us/` a contacto; y las páginas de la plantilla, el blog y `wp-admin` responden
410 (eliminadas), para que Google las quite.

**Después de unas semanas** (cuando no queden pagos pendientes del subdominio): en `public_html/tienda` se puede
borrar todo excepto `.htaccess` (la redirección sigue funcionando), y borrar `/home/amandoes/wordpress-respaldo` cuando
el cliente confirme que no necesita nada del sitio anterior.

## Actualizar la tienda más adelante
1. `npm run build:hosting`
2. Sube de nuevo el contenido de `deploy-hosting/` a `public_html` **sin borrar** la carpeta `uploads/productos`
   (ahí están las fotos subidas desde la intranet).

## Copiar datos desde Cloudflare (si hubo cambios allá)
```
npm run export:d1-mysql
```
Genera `database/datos-cloudflare-AAAA-MM-DD.sql` para importar en phpMyAdmin (reemplaza productos y aromas y agrega pedidos).
