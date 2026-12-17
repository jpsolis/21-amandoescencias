-- ============================================================================
-- Amando Esencias · Migración 2026-12-16: aromas por componente en los packs
-- ----------------------------------------------------------------------------
-- Cada pack puede indicar sus "componentes con aroma" (ej: Trío de aromas =
-- 3 home spray). Al agregar el pack al carro, el cliente elige un aroma para
-- cada componente. Se administra en la intranet (Administrador de imágenes →
-- Productos → editar pack → "Componentes con aroma").
--
-- Cómo aplicarla en el hosting (cPanel → phpMyAdmin):
--   1. Selecciona la base de datos de la tienda.
--   2. Pestaña "SQL", pega este archivo completo y ejecuta.
-- Si dice "#1060 Duplicate column name 'aroma_slots'", ya estaba aplicada.
-- ============================================================================

ALTER TABLE products
  ADD COLUMN aroma_slots VARCHAR(1000) NULL DEFAULT NULL
    COMMENT 'Packs: JSON con los componentes que llevan aroma, ej: ["Home spray 250 ml","Vela aromática"]'
    AFTER aroma_required;

-- Componentes iniciales de los packs actuales (solo si existen y aún no tienen).
-- Se pueden cambiar después desde la intranet.
UPDATE products SET aroma_slots = '["Home spray","Difusor de varillas","Aroma para auto"]'
  WHERE id = 'pack-aura-esencial' AND aroma_slots IS NULL;
UPDATE products SET aroma_slots = '["Home spray 250 ml","Home spray 250 ml","Home spray 250 ml"]'
  WHERE id = 'pack-trio-aromas' AND aroma_slots IS NULL;
UPDATE products SET aroma_slots = '["Home spray","Vela aromática","Difusor de varillas"]'
  WHERE id = 'pack-suspiro-esencias' AND aroma_slots IS NULL;
UPDATE products SET aroma_slots = '["Home spray 500 ml","Vela aromática","Difusor ámbar"]'
  WHERE id = 'pack-pasion-olfativa' AND aroma_slots IS NULL;
