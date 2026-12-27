-- ============================================================================
-- Amando Esencias · Migración 2026-12-27: Mantenedor de Servicios
-- ----------------------------------------------------------------------------
-- Crea la tabla `servicios` (tarjetas de la sección "Productos y servicios") y
-- carga las seis tarjetas que la página ya mostraba. No toca otras tablas.
-- Mientras no se aplique, la página sigue mostrando los textos fijos de antes.
--
-- Cómo aplicarla en el hosting (cPanel → phpMyAdmin):
--   1. Selecciona la base de datos de la tienda.
--   2. Pestaña "SQL", pega este archivo completo y ejecuta.
-- Si dice "#1050 La tabla 'servicios' ya existe", ya estaba aplicada.
-- ============================================================================

SET NAMES utf8mb4;

CREATE TABLE `servicios` (
  `id`          INT UNSIGNED     NOT NULL AUTO_INCREMENT,
  `title`       VARCHAR(100)     NOT NULL COMMENT 'Título de la tarjeta',
  `description` VARCHAR(300)     NOT NULL DEFAULT '',
  `price_label` VARCHAR(60)      NOT NULL DEFAULT '' COMMENT 'Texto libre, ej: Desde $9.990, Consulta fechas',
  `image_url`   VARCHAR(300)     NULL DEFAULT NULL COMMENT 'NULL = se muestra el ícono',
  `icon`        VARCHAR(20)      NOT NULL DEFAULT 'leaf' COMMENT 'Ícono cuando no hay imagen',
  `active`      TINYINT(1)       NOT NULL DEFAULT 1 COMMENT '0 = oculto en la página',
  `sort_order`  INT              NOT NULL DEFAULT 0 COMMENT 'Menor = aparece antes',
  `created_at`  DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`  DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Tarjetas de la sección Productos y servicios';

INSERT INTO `servicios` (`title`, `description`, `price_label`, `image_url`, `icon`, `active`, `sort_order`) VALUES
  ('Home Spray', 'Perfuma ambientes, cortinas y textiles al instante, en formatos de 250 y 500 ml.', 'Desde $9.990', '/img/home-spray.webp', 'leaf', 1, 10),
  ('Difusor de varillas', 'Aroma continuo y elegante para livings, dormitorios y recepciones.', 'Desde $13.990', '/img/difusor-varillas.webp', 'leaf', 1, 20),
  ('Difusor para auto', 'Tu fragancia favorita colgando del espejo, en cada viaje.', '$5.990', '/img/difusor-auto.webp', 'leaf', 1, 30),
  ('Packs de regalo', 'Combinaciones de home spray, difusor y aroma de auto listas para regalar.', 'Desde $24.900', '/img/packs.webp', 'package', 1, 40),
  ('Perfume para telas por mayor', 'Litros para tu emprendimiento o tu marca propia, con precio especial sobre 5 litros.', '$24.900 / litro', NULL, 'shirt', 1, 50),
  ('Talleres olfativos', 'Experiencias guiadas para crear tus propias mezclas y llevarte tus productos.', 'Consulta fechas', NULL, 'flask', 1, 60);
