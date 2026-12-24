-- ============================================================================
-- Amando Esencias · Migración 2026-12-24: despacho en Rancagua y Machalí
-- ----------------------------------------------------------------------------
-- En `orders`:
--   delivery_method  acepta 'local' (despacho propio con recargo)
--   delivery_fee     recargo cobrado, en pesos (ya incluido en `total`)
-- No borra ni cambia datos. Mientras no se aplique, la tienda sigue vendiendo y
-- la opción de despacho en Rancagua o Machalí no aparece en la compra.
--
-- Cómo aplicarla en el hosting (cPanel → phpMyAdmin):
--   1. Selecciona la base de datos de la tienda.
--   2. Pestaña "SQL", pega este archivo completo y ejecuta.
-- Si dice "#1060 Duplicate column name 'delivery_fee'", ya estaba aplicada.
-- ============================================================================

ALTER TABLE orders
  MODIFY delivery_method ENUM('envio','retiro','curso','local') NOT NULL COMMENT 'envio = por pagar; retiro = Machalí; curso = inscripción; local = despacho propio con recargo',
  ADD COLUMN delivery_fee INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Recargo del despacho en Rancagua o Machalí (CLP), incluido en total' AFTER total;
