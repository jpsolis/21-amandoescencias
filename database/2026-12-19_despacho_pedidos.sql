-- ============================================================================
-- Amando Esencias · Migración 2026-12-19: despacho y aviso de los pedidos
-- ----------------------------------------------------------------------------
-- Agrega a `orders`:
--   dispatched_at  fecha en que se marcó como despachado o entregado (intranet → Pedidos)
--   notified_at    fecha en que se envió el correo de aviso al negocio (evita duplicados)
-- No borra ni cambia datos. Mientras no se aplique, los pedidos se ven en la intranet y el
-- correo se envía, pero no se puede marcar el despacho.
--
-- Cómo aplicarla en el hosting (cPanel → phpMyAdmin):
--   1. Selecciona la base de datos de la tienda.
--   2. Pestaña "SQL", pega este archivo completo y ejecuta.
-- Si dice "#1060 Duplicate column name", ya estaba aplicada.
-- ============================================================================

ALTER TABLE orders
  ADD COLUMN dispatched_at DATETIME NULL DEFAULT NULL COMMENT 'Despachado o entregado (UTC); NULL = por despachar',
  ADD COLUMN notified_at   DATETIME NULL DEFAULT NULL COMMENT 'Correo de aviso al negocio enviado (UTC)';
