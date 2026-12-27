<?php
/**
 * Configuración del servidor de la tienda Amando Esencias (hosting PHP + MySQL).
 *
 * CÓMO USARLO
 *  1. Copia este archivo con el nombre  amandoesencias-config.php  en la carpeta de tu
 *     usuario del hosting, FUERA de public_html (ej: /home/amandoes/amandoesencias-config.php
 *     si la tienda está en /home/amandoes/public_html/tienda). Así queda fuera del alcance web.
 *     La API lo busca automáticamente hasta 3 carpetas más arriba de la tienda.
 *     Alternativa: guárdalo como  api/config.php  (también está bloqueado por .htaccess).
 *  2. Completa los valores. Las claves nunca se suben a git ni se envían por chat.
 */
return [
    // Dirección pública de la tienda (sin / al final). Se usa para los retornos de Mercado Pago.
    'site_url' => 'https://tienda.amandoesencias.cl',

    // Base de datos MySQL creada en cPanel.
    'db' => [
        'host'     => 'localhost',
        'port'     => 3306,
        'name'     => 'amandoes_db_amandoescencias',
        'user'     => 'amandoes_USUARIO',      // usuario MySQL creado en cPanel
        'password' => '',                      // su contraseña
    ],

    // Intranet (Administrador de imágenes).
    'admin_user' => '',
    // Hash de la contraseña inicial (deja de valer cuando el usuario la cambia en la intranet). Genéralo con:
    //   php -r "echo password_hash('TU_CONTRASEÑA', PASSWORD_DEFAULT), PHP_EOL;"
    'admin_password_hash' => '',
    // Clave aleatoria de 64 caracteres para firmar la sesión. Genérala con:
    //   php -r "echo bin2hex(random_bytes(32)), PHP_EOL;"
    'session_secret' => '',

    // Correo del negocio que recibe un aviso por cada compra pagada ('' = no enviar).
    // Debe ser una casilla del mismo dominio de la tienda (también se usa como remitente).
    'order_notify_email' => 'contacto@amandoesencias.cl',

    // Pasarelas que se ofrecen al comprador, en orden (la primera queda preseleccionada).
    // Solo aparecen las que tienen sus credenciales completas más abajo.
    'payment_providers' => ['transbank', 'mercadopago'],

    // Transbank Webpay Plus.
    //   'integration' = ambiente de PRUEBAS (sin dinero real). Si los dos campos siguientes quedan
    //                   vacíos, se usan las credenciales públicas de prueba de Transbank.
    //   'production'  = cobros REALES: requiere el código de comercio y la llave secreta del negocio.
    'tbk_environment'    => 'integration',
    'tbk_commerce_code'  => '',   // código de comercio (12 dígitos, empieza con 5970)
    'tbk_api_key_secret' => '',   // llave secreta (Tbk-Api-Key-Secret). Nunca compartirla.

    // Mercado Pago (Checkout Pro). Se ofrece cuando 'mp_access_token' tiene valor.
    'mp_access_token'   => '',      // Access Token (APP_USR-...). Nunca compartirlo.
    'mp_webhook_secret' => '',      // Clave secreta del webhook (Tus integraciones → Webhooks).
    'mp_test'           => false,   // true mientras se usen credenciales de usuarios de prueba.
    // Webhook a configurar en Mercado Pago (evento "Pagos"):
    //   https://tienda.amandoesencias.cl/api/webhooks/mercadopago
];
