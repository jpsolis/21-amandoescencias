-- ============================================================================
-- Amando Esencias · Migración 2026-12-17: varios packs en la sección Packs
-- ----------------------------------------------------------------------------
-- La vitrina de Packs pasa de una sola tarjeta a una lista de packs: cada uno
-- con imagen principal, hasta 3 secundarias, textos, precio opcional, visible u
-- oculto, un orden y (opcional) el producto de la tienda que se agrega al carro.
-- El pack que ya existía (id 1) se conserva como el primero.
-- Requiere la migración 2026-12-15_vitrina_packs.sql.
--
-- Cómo aplicarla en el hosting (cPanel → phpMyAdmin):
--   1. Selecciona la base de datos de la tienda.
--   2. Pestaña "SQL", pega este archivo completo y ejecuta.
-- Si dice "#1060 Duplicate column name 'sort_order'", ya estaba aplicada.
-- ============================================================================

ALTER TABLE vitrina_packs
  MODIFY id INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT 'Identificador del pack',
  ADD COLUMN sort_order INT NOT NULL DEFAULT 0 COMMENT 'Menor = aparece antes' AFTER active,
  ADD COLUMN product_id VARCHAR(60) NULL DEFAULT NULL COMMENT 'Producto de la tienda que se agrega al carro' AFTER active,
  COMMENT = 'Packs de la sección Packs de la página';
