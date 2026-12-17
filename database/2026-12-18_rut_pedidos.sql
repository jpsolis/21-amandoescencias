-- ============================================================================
-- Amando Esencias · Migración 2026-12-18: RUT del comprador en los pedidos
-- ----------------------------------------------------------------------------
-- Agrega la columna `rut` a `orders` (se pide al elegir "Envío a domicilio").
-- No borra ni cambia datos. Mientras no se aplique, la tienda sigue vendiendo y
-- el RUT queda al inicio de los comentarios del pedido (columna `notes`).
--
-- Cómo aplicarla en el hosting (cPanel → phpMyAdmin):
--   1. Selecciona la base de datos de la tienda.
--   2. Pestaña "SQL", pega este archivo completo y ejecuta.
-- Si dice "#1060 Duplicate column name 'rut'", ya estaba aplicada.
-- ============================================================================

ALTER TABLE orders
  ADD COLUMN rut VARCHAR(12) NULL DEFAULT NULL COMMENT 'RUT del comprador (solo envío a domicilio), ej: 12345678-5' AFTER phone;
