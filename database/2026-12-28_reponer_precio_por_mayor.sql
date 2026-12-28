-- ============================================================================
-- Amando Esencias · Repone el precio por mayor de "Perfume para telas por mayor"
-- ----------------------------------------------------------------------------
-- Solo si el descuento no aparece en la tienda: el producto se guardó desde una
-- pantalla antigua de la intranet y perdió sus precios por cantidad.
--   1 a 4 litros: $24.900 · 5 a 9: $19.900 · 10: $18.500 c/u, máximo 10 por compra.
-- No cambia la foto ni los textos. Se puede ejecutar más de una vez.
--
-- cPanel → phpMyAdmin → base de datos de la tienda → pestaña "SQL" → pegar y ejecutar.
-- ============================================================================

UPDATE `product_variants`
SET `price` = 24900,
    `price_tiers` = '[{"min":5,"price":19900},{"min":10,"price":18500}]',
    `max_qty` = 10
WHERE `product_id` = 'perfume-telas-por-mayor' AND `id` = '1l';
