-- =====================================================================
-- Migración: pasarela Transbank Webpay Plus — tabla `orders`
-- Base: amandoes_db_amandoescencias · Para ejecutar UNA VEZ en phpMyAdmin
-- Fecha: 2026-12-08
--
-- Agrega columnas; NO borra ni modifica datos existentes.
-- Los pedidos que ya existan reciben un número correlativo automáticamente.
-- Si al ejecutarlo aparece el error #1060 ("Nombre duplicado de columna" /
-- "Duplicate column name"), la migración ya estaba aplicada y este intento
-- no cambió nada: no hay que hacer nada más.
-- =====================================================================

USE `amandoes_db_amandoescencias`;

ALTER TABLE `orders`
  -- Número de pedido corto y correlativo (se muestra como AE-00000012 y se envía
  -- a Webpay como orden de compra AE00000012, máximo 26 caracteres).
  ADD COLUMN `order_number`        INT UNSIGNED     NOT NULL AUTO_INCREMENT COMMENT 'Número de pedido correlativo' AFTER `id`,
  ADD UNIQUE KEY `uq_orders_number` (`order_number`),
  -- Pasarela con la que se intentó pagar: transbank | mercadopago
  ADD COLUMN `payment_provider`    VARCHAR(20)      NULL DEFAULT NULL COMMENT 'transbank | mercadopago' AFTER `total`,
  -- Datos de la transacción Webpay (nunca se guardan números completos de tarjeta)
  ADD COLUMN `tbk_token`           VARCHAR(64)      NULL DEFAULT NULL COMMENT 'Token de la transacción Webpay' AFTER `payment_status`,
  ADD COLUMN `card_last4`          VARCHAR(4)       NULL DEFAULT NULL COMMENT 'Últimos 4 dígitos de la tarjeta' AFTER `tbk_token`,
  ADD COLUMN `payment_type_code`   VARCHAR(4)       NULL DEFAULT NULL COMMENT 'VD débito, VN crédito, VC/SI/S2/NC cuotas, VP prepago' AFTER `card_last4`,
  ADD COLUMN `installments_number` TINYINT UNSIGNED NULL DEFAULT NULL COMMENT 'Cantidad de cuotas' AFTER `payment_type_code`,
  ADD KEY `idx_orders_tbk_token` (`tbk_token`);
