-- ============================================================================
-- Amando Esencias · Migración 2026-12-28: Novedades y precio por mayor
-- ----------------------------------------------------------------------------
-- 1. Crea la tabla `novedades`, vacía (popup de promociones y noticias).
-- 2. Agrega a los formatos el precio por cantidad y el máximo por compra.
-- 3. Crea el producto "Perfume para telas por mayor" (por litro):
--      1 a 4 litros: $24.900 · 5 a 9: $19.900 · 10: $18.500 c/u,
--      máximo 10 litros por compra, sumando todos los aromas.
-- No borra datos. Mientras no se aplique, la página funciona igual que antes.
--
-- Cómo aplicarla en el hosting (cPanel → phpMyAdmin):
--   1. Selecciona la base de datos de la tienda.
--   2. Pestaña "SQL", pega este archivo completo y ejecuta.
-- Si dice "#1050 La tabla 'novedades' ya existe", ya estaba aplicada.
-- ============================================================================

SET NAMES utf8mb4;

CREATE TABLE `novedades` (
  `id`            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `kind`          ENUM('promocion','noticia') NOT NULL DEFAULT 'promocion' COMMENT 'Etiqueta sobre el título',
  `title`         VARCHAR(100) NOT NULL,
  `description`   VARCHAR(500) NOT NULL DEFAULT '',
  `image_url`     VARCHAR(300) NULL DEFAULT NULL,
  `button_type`   ENUM('ninguno','producto','seccion','whatsapp') NOT NULL DEFAULT 'ninguno',
  `button_text`   VARCHAR(40)  NOT NULL DEFAULT '',
  `button_target` VARCHAR(60)  NOT NULL DEFAULT '' COMMENT 'Id del producto o de la sección',
  `starts_on`     DATE         NULL DEFAULT NULL COMMENT 'Primer día visible (hora de Chile); NULL = desde ya',
  `ends_on`       DATE         NULL DEFAULT NULL COMMENT 'Último día visible (hora de Chile); NULL = sin término',
  `active`        TINYINT(1)   NOT NULL DEFAULT 1 COMMENT '0 = oculta',
  `sort_order`    INT          NOT NULL DEFAULT 0 COMMENT 'Menor = aparece antes',
  `created_at`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Promociones y noticias del popup de inicio';

ALTER TABLE `product_variants`
  ADD COLUMN `price_tiers` VARCHAR(500) NULL DEFAULT NULL COMMENT 'Precio por cantidad, JSON: [{"min":5,"price":19900}]' AFTER `regular_price`,
  ADD COLUMN `max_qty` SMALLINT UNSIGNED NULL DEFAULT NULL COMMENT 'Máximo por compra, sumando aromas; NULL = 20 por aroma' AFTER `price_tiers`;

INSERT IGNORE INTO `products` (`id`, `name`, `description`, `category`, `image_url`, `aroma_required`, `in_stock`, `active`, `sort_order`) VALUES
  ('perfume-telas-por-mayor', 'Perfume para telas por mayor', 'Litros para tu emprendimiento o tu marca propia. Mientras más litros llevas, menos pagas por cada uno. Puedes combinar aromas.', 'refil-esencias', NULL, 1, 1, 1, 120);

INSERT IGNORE INTO `product_variants` (`product_id`, `id`, `label`, `price`, `regular_price`, `price_tiers`, `max_qty`, `sort_order`) VALUES
  ('perfume-telas-por-mayor', '1l', '1 litro', 24900, NULL, '[{"min":5,"price":19900},{"min":10,"price":18500}]', 10, 0);
