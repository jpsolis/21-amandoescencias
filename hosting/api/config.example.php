<?php
/**
 * Configuración del servidor de la tienda Amando Esencias (hosting PHP + MySQL).
 *
 * CÓMO USARLO
 *  1. Copia este archivo con el nombre  amandoesencias-config.php  en la carpeta de tu
 *     cuenta del hosting que está UN NIVEL ARRIBA de la carpeta del subdominio
 *     (ej: /home/amandoes/amandoesencias-config.php si el subdominio está en
 *     /home/amandoes/tienda.amandoesencias.cl). Así queda fuera del alcance web.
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
    // Hash de la contraseña (recomendado). Genéralo con:
    //   php -r "echo password_hash('TU_CONTRASEÑA', PASSWORD_DEFAULT), PHP_EOL;"
    'admin_password_hash' => '',
    // Clave aleatoria de 64 caracteres para firmar la sesión. Genérala con:
    //   php -r "echo bin2hex(random_bytes(32)), PHP_EOL;"
    'session_secret' => '',

    // Mercado Pago (Tus integraciones > Credenciales). Vacío = pago en línea desactivado.
    'mp_access_token'   => '',
    'mp_webhook_secret' => '',
];
