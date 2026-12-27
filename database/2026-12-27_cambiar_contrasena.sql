-- ============================================================================
-- Amando Esencias · Migración 2026-12-27: cambiar la contraseña de la intranet
-- ----------------------------------------------------------------------------
-- Crea la tabla `admin_credenciales` vacía. No toca otras tablas ni cambia la
-- contraseña actual: mientras no haya una fila, vale la del archivo de configuración.
-- Mientras no se aplique, se puede ingresar igual, pero no cambiar la contraseña.
--
-- Cómo aplicarla en el hosting (cPanel → phpMyAdmin):
--   1. Selecciona la base de datos de la tienda.
--   2. Pestaña "SQL", pega este archivo completo y ejecuta.
-- Si dice "#1050 La tabla 'admin_credenciales' ya existe", ya estaba aplicada.
--
-- Si olvidan la contraseña (vuelve a valer la del archivo de configuración):
--   DELETE FROM admin_credenciales;
-- ============================================================================

CREATE TABLE `admin_credenciales` (
  `username`      VARCHAR(100) NOT NULL COMMENT 'Usuario de la intranet (admin_user de la configuración)',
  `password_hash` VARCHAR(255) NOT NULL COMMENT 'Hash de la contraseña elegida en la intranet',
  `updated_at`    DATETIME     NOT NULL,
  PRIMARY KEY (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Contraseña cambiada desde la intranet; sin fila vale la de la configuración';
