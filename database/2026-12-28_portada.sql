-- ============================================================================
-- Amando Esencias · Migración 2026-12-28: Portada editable
-- ----------------------------------------------------------------------------
-- Crea la tabla `portada`, vacía. Guarda la foto principal de la página y el
-- texto de su cartelito. No toca otras tablas.
-- Mientras no se aplique, o mientras esté vacía, la página muestra la foto de
-- siempre (Mango Tentación).
--
-- Cómo aplicarla en el hosting (cPanel → phpMyAdmin):
--   1. Selecciona la base de datos de la tienda.
--   2. Pestaña "SQL", pega este archivo completo y ejecuta.
-- Si dice "#1050 La tabla 'portada' ya existe", ya estaba aplicada.
-- ============================================================================

SET NAMES utf8mb4;

CREATE TABLE `portada` (
  `id`          TINYINT UNSIGNED NOT NULL COMMENT 'Siempre 1: hay una sola portada',
  `image_url`   VARCHAR(300)     NULL DEFAULT NULL COMMENT 'NULL = foto original (/img/hero.webp)',
  `badge_title` VARCHAR(40)      NOT NULL DEFAULT '' COMMENT 'Título del cartelito',
  `badge_text`  VARCHAR(60)      NOT NULL DEFAULT '' COMMENT 'Frase del cartelito; sin título ni frase no se muestra',
  `updated_at`  DATETIME         NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Foto principal de la página; sin fila vale la original';
