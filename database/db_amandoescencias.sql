-- =====================================================================
-- Base de datos: amandoes_db_amandoescencias (ya creada en el hosting)
-- Tienda en línea Amando Esencias (productos, formatos, aromas y pedidos)
-- Motor: MySQL 5.7+ / MariaDB 10.3+ · Para importar en phpMyAdmin
-- Generado: 2026-12-03 · Datos iniciales: catálogo 2025 (15 productos, 27 aromas)
--
-- IMPORTANTE: este script BORRA y vuelve a crear las tablas. Ejecútalo solo
-- para dejar la base desde cero; si ya tiene pedidos o productos editados,
-- esos datos se pierden.
-- =====================================================================

USE `amandoes_db_amandoescencias`;

SET NAMES utf8mb4;
SET time_zone = '+00:00';
SET FOREIGN_KEY_CHECKS = 0;

-- ---------------------------------------------------------------------
-- Productos de la tienda (editables desde el Administrador de imágenes)
-- ---------------------------------------------------------------------
DROP TABLE IF EXISTS `product_variants`;
DROP TABLE IF EXISTS `products`;
CREATE TABLE `products` (
  `id`             VARCHAR(60)  NOT NULL COMMENT 'Identificador (slug), ej: home-spray',
  `name`           VARCHAR(80)  NOT NULL COMMENT 'Título',
  `description`    VARCHAR(300) NOT NULL DEFAULT '' COMMENT 'Descripción corta',
  `category`       ENUM('hogar','auto-viaje','refil-esencias','packs') NOT NULL,
  `image_url`      VARCHAR(300) NULL DEFAULT NULL COMMENT '/img/... (estática), /media/... (subida) o https://...',
  `aroma_required` TINYINT(1)   NOT NULL DEFAULT 0 COMMENT '1 = el cliente elige aroma',
  `aroma_slots`    VARCHAR(1000) NULL DEFAULT NULL COMMENT 'Packs: JSON con los componentes que llevan aroma, ej: ["Home spray 250 ml","Vela aromática"]',
  `in_stock`       TINYINT(1)   NOT NULL DEFAULT 1 COMMENT '0 = agotado',
  `active`         TINYINT(1)   NOT NULL DEFAULT 1 COMMENT '0 = oculto en la tienda',
  `sort_order`     INT          NOT NULL DEFAULT 0 COMMENT 'Menor = aparece antes',
  `created_at`     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_products_active_order` (`active`, `sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Productos de la tienda';

-- ---------------------------------------------------------------------
-- Formatos y precios de cada producto (ej: 250 ml / 500 ml)
-- ---------------------------------------------------------------------
CREATE TABLE `product_variants` (
  `product_id`    VARCHAR(60)  NOT NULL,
  `id`            VARCHAR(30)  NOT NULL COMMENT 'Código del formato dentro del producto, ej: 250',
  `label`         VARCHAR(40)  NOT NULL COMMENT 'Ej: 250 ml',
  `price`         INT UNSIGNED NOT NULL COMMENT 'Precio de venta en CLP',
  `regular_price` INT UNSIGNED NULL DEFAULT NULL COMMENT 'Precio normal (solo si está en oferta)',
  `price_tiers`   VARCHAR(500) NULL DEFAULT NULL COMMENT 'Precio por cantidad, JSON: [{"min":5,"price":19900}]',
  `max_qty`       SMALLINT UNSIGNED NULL DEFAULT NULL COMMENT 'Máximo por compra, sumando aromas; NULL = 20 por aroma',
  `sort_order`    INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (`product_id`, `id`),
  CONSTRAINT `fk_variants_product` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`)
    ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Formatos y precios';

-- ---------------------------------------------------------------------
-- Lista común de aromas, agrupada
-- ---------------------------------------------------------------------
DROP TABLE IF EXISTS `aromas`;
CREATE TABLE `aromas` (
  `name`       VARCHAR(50) NOT NULL,
  `group_name` VARCHAR(40) NOT NULL COMMENT 'Ej: Cítricos y frescos',
  `sort_order` INT         NOT NULL DEFAULT 0,
  PRIMARY KEY (`name`),
  KEY `idx_aromas_order` (`sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Aromas disponibles';

-- ---------------------------------------------------------------------
-- Pedidos de la tienda (pago con Mercado Pago)
-- ---------------------------------------------------------------------
DROP TABLE IF EXISTS `orders`;
CREATE TABLE `orders` (
  `id`               CHAR(36)     NOT NULL COMMENT 'UUID; session_id en Webpay / external_reference en Mercado Pago',
  `order_number`     INT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT 'Número de pedido correlativo (AE-00000012)',
  `created_at`       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `status`           ENUM('pending','approved','in_process','rejected','cancelled','refunded','amount_mismatch','error')
                     NOT NULL DEFAULT 'pending',
  `customer_name`    VARCHAR(80)  NOT NULL,
  `email`            VARCHAR(120) NOT NULL,
  `phone`            VARCHAR(20)  NOT NULL,
  `rut`              VARCHAR(12)  NULL DEFAULT NULL COMMENT 'RUT del comprador (solo envío a domicilio), ej: 12345678-5',
  `delivery_method`  ENUM('envio','retiro','curso','local') NOT NULL COMMENT 'envio = por pagar; retiro = Machalí; curso = inscripción; local = despacho propio con recargo',
  `region`           VARCHAR(60)  NULL DEFAULT NULL,
  `comuna`           VARCHAR(60)  NULL DEFAULT NULL,
  `address`          VARCHAR(160) NULL DEFAULT NULL,
  `notes`            VARCHAR(500) NULL DEFAULT NULL,
  `items_json`       LONGTEXT     NOT NULL COMMENT 'Líneas del pedido (JSON): título, aroma, cantidad y precio',
  `total`            INT UNSIGNED NOT NULL COMMENT 'CLP cobrado: productos + delivery_fee',
  `delivery_fee`     INT UNSIGNED NOT NULL DEFAULT 0 COMMENT 'Recargo del despacho en Rancagua o Machalí (CLP), incluido en total',
  `curso_id`         INT UNSIGNED NULL DEFAULT NULL COMMENT 'Curso (solo inscripciones)',
  `seats`            SMALLINT UNSIGNED NULL DEFAULT NULL COMMENT 'Cupos comprados (solo inscripciones)',
  `payment_provider` VARCHAR(20)  NULL DEFAULT NULL COMMENT 'transbank | mercadopago',
  `mp_preference_id` VARCHAR(100) NULL DEFAULT NULL,
  `payment_id`       VARCHAR(30)  NULL DEFAULT NULL COMMENT 'Código de autorización (Webpay) o id de pago (Mercado Pago)',
  `payment_status`   VARCHAR(30)  NULL DEFAULT NULL,
  `tbk_token`        VARCHAR(64)  NULL DEFAULT NULL COMMENT 'Token de la transacción Webpay',
  `card_last4`       VARCHAR(4)   NULL DEFAULT NULL COMMENT 'Últimos 4 dígitos de la tarjeta',
  `payment_type_code` VARCHAR(4)  NULL DEFAULT NULL COMMENT 'VD débito, VN crédito, VC/SI/S2/NC cuotas, VP prepago',
  `installments_number` TINYINT UNSIGNED NULL DEFAULT NULL COMMENT 'Cantidad de cuotas',
  `dispatched_at`    DATETIME     NULL DEFAULT NULL COMMENT 'Despachado o entregado (UTC); NULL = por despachar',
  `notified_at`      DATETIME     NULL DEFAULT NULL COMMENT 'Correo de aviso al negocio enviado (UTC)',
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_orders_number` (`order_number`),
  KEY `idx_orders_tbk_token` (`tbk_token`),
  KEY `idx_orders_status_created` (`status`, `created_at`),
  KEY `idx_orders_email` (`email`),
  KEY `idx_orders_curso` (`curso_id`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Pedidos';

-- ---------------------------------------------------------------------
-- Cursos y talleres (las inscripciones son pedidos con delivery_method = 'curso')
-- ---------------------------------------------------------------------
DROP TABLE IF EXISTS `cursos`;
CREATE TABLE `cursos` (
  `id`          INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  `title`       VARCHAR(100)      NOT NULL COMMENT 'Título del curso',
  `description` VARCHAR(2000)     NOT NULL DEFAULT '' COMMENT 'Descripción',
  `starts_at`   DATETIME          NOT NULL COMMENT 'Fecha y hora de inicio, hora de Chile (America/Santiago)',
  `end_time`    TIME              NULL DEFAULT NULL COMMENT 'Hora de término (mismo día), opcional',
  `location`    VARCHAR(160)      NOT NULL COMMENT 'Lugar',
  `price`       INT UNSIGNED      NOT NULL COMMENT 'Valor por cupo en CLP',
  `price_note`  VARCHAR(100)      NOT NULL DEFAULT '' COMMENT 'Nota junto al valor, ej: materiales incluidos',
  `capacity`    SMALLINT UNSIGNED NOT NULL COMMENT 'Cupos totales',
  `image_url`   VARCHAR(300)      NULL DEFAULT NULL,
  `active`      TINYINT(1)        NOT NULL DEFAULT 1 COMMENT '0 = oculto en la página',
  `created_at`  DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`  DATETIME          NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_cursos_active_start` (`active`, `starts_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Cursos y talleres';

-- ---------------------------------------------------------------------
-- Packs de la sección Packs: imagen principal + hasta 3 secundarias, en orden
-- ---------------------------------------------------------------------
DROP TABLE IF EXISTS `vitrina_packs`;
CREATE TABLE `vitrina_packs` (
  `id`          INT UNSIGNED     NOT NULL AUTO_INCREMENT COMMENT 'Identificador del pack',
  `title`       VARCHAR(100)     NOT NULL DEFAULT '',
  `description` VARCHAR(1000)    NOT NULL DEFAULT '',
  `price`       INT UNSIGNED     NULL DEFAULT NULL COMMENT 'CLP; NULL = no se muestra precio',
  `price_note`  VARCHAR(100)     NOT NULL DEFAULT '' COMMENT 'Ej: "desde", "por pack"',
  `image_main`  VARCHAR(300)     NULL DEFAULT NULL,
  `image_2`     VARCHAR(300)     NULL DEFAULT NULL,
  `image_3`     VARCHAR(300)     NULL DEFAULT NULL,
  `image_4`     VARCHAR(300)     NULL DEFAULT NULL,
  `active`      TINYINT(1)       NOT NULL DEFAULT 0 COMMENT 'Visible en la página',
  `product_id`  VARCHAR(60)      NULL DEFAULT NULL COMMENT 'Producto de la tienda que se agrega al carro',
  `sort_order`  INT              NOT NULL DEFAULT 0 COMMENT 'Menor = aparece antes',
  `updated_at`  DATETIME         NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Packs de la sección Packs de la página';

-- ---------------------------------------------------------------------
-- Servicios: tarjetas de la sección Productos y servicios
-- ---------------------------------------------------------------------
DROP TABLE IF EXISTS `servicios`;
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

-- ---------------------------------------------------------------------
-- Portada: foto principal de la página (vacía = la original)
-- ---------------------------------------------------------------------
DROP TABLE IF EXISTS `portada`;
CREATE TABLE `portada` (
  `id`          TINYINT UNSIGNED NOT NULL COMMENT 'Siempre 1: hay una sola portada',
  `image_url`   VARCHAR(300)     NULL DEFAULT NULL COMMENT 'NULL = foto original (/img/hero.webp)',
  `badge_title` VARCHAR(40)      NOT NULL DEFAULT '' COMMENT 'Título del cartelito',
  `badge_text`  VARCHAR(60)      NOT NULL DEFAULT '' COMMENT 'Frase del cartelito; sin título ni frase no se muestra',
  `updated_at`  DATETIME         NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Foto principal de la página; sin fila vale la original';

-- ---------------------------------------------------------------------
-- Novedades: promociones y noticias del popup de inicio
-- ---------------------------------------------------------------------
DROP TABLE IF EXISTS `novedades`;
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

-- ---------------------------------------------------------------------
-- Contraseña de la intranet cambiada por el usuario (vacía = vale la de la configuración)
-- ---------------------------------------------------------------------
DROP TABLE IF EXISTS `admin_credenciales`;
CREATE TABLE `admin_credenciales` (
  `username`      VARCHAR(100) NOT NULL COMMENT 'Usuario de la intranet (admin_user de la configuración)',
  `password_hash` VARCHAR(255) NOT NULL COMMENT 'Hash de la contraseña elegida en la intranet',
  `updated_at`    DATETIME     NOT NULL,
  PRIMARY KEY (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Contraseña cambiada desde la intranet; sin fila vale la de la configuración';

-- ---------------------------------------------------------------------
-- Intentos fallidos de login a la intranet (bloqueo tras 5 en 15 min)
-- ---------------------------------------------------------------------
DROP TABLE IF EXISTS `login_attempts`;
CREATE TABLE `login_attempts` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `ip` VARCHAR(45)     NOT NULL COMMENT 'IPv4 o IPv6',
  `ts` BIGINT          NOT NULL COMMENT 'Fecha del intento en milisegundos (epoch)',
  PRIMARY KEY (`id`),
  KEY `idx_login_attempts_ip_ts` (`ip`, `ts`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='Intentos de login fallidos';

SET FOREIGN_KEY_CHECKS = 1;

-- =====================================================================
-- Datos iniciales
-- =====================================================================
START TRANSACTION;

INSERT INTO `servicios` (`title`, `description`, `price_label`, `image_url`, `icon`, `active`, `sort_order`) VALUES
  ('Home Spray', 'Perfuma ambientes, cortinas y textiles al instante, en formatos de 250 y 500 ml.', 'Desde $9.990', '/img/home-spray.webp', 'leaf', 1, 10),
  ('Difusor de varillas', 'Aroma continuo y elegante para livings, dormitorios y recepciones.', 'Desde $13.990', '/img/difusor-varillas.webp', 'leaf', 1, 20),
  ('Difusor para auto', 'Tu fragancia favorita colgando del espejo, en cada viaje.', '$5.990', '/img/difusor-auto.webp', 'leaf', 1, 30),
  ('Packs de regalo', 'Combinaciones de home spray, difusor y aroma de auto listas para regalar.', 'Desde $24.900', '/img/packs.webp', 'package', 1, 40),
  ('Perfume para telas por mayor', 'Litros para tu emprendimiento o tu marca propia, con precio especial sobre 5 litros.', '$24.900 / litro', NULL, 'shirt', 1, 50),
  ('Talleres olfativos', 'Experiencias guiadas para crear tus propias mezclas y llevarte tus productos.', 'Consulta fechas', NULL, 'flask', 1, 60);

INSERT INTO `products` (`id`, `name`, `description`, `category`, `image_url`, `aroma_required`, `in_stock`, `active`, `sort_order`, `created_at`, `updated_at`) VALUES
  ('home-spray', 'Home Spray', 'Perfuma ambientes, cortinas y textiles al instante.', 'hogar', '/img/home-spray.webp', 1, 1, 1, 10, '2026-11-28 00:00:00', '2026-11-28 00:00:00'),
  ('difusor-ambiental', 'Difusor de varillas', 'Aroma continuo y elegante para livings, dormitorios y recepciones.', 'hogar', '/img/difusor-varillas.webp', 1, 1, 1, 20, '2026-11-28 00:00:00', '2026-11-28 00:00:00'),
  ('vela-soja', 'Vela de soja', 'Vela aromática de cera de soja de 100 g.', 'hogar', '/img/velas.webp', 1, 0, 1, 30, '2026-11-28 00:00:00', '2026-11-28 00:00:00'),
  ('difusor-inteligente', 'Difusor inteligente', 'Difusor de 140 ml para aromatizar espacios amplios de forma continua.', 'hogar', NULL, 0, 1, 1, 40, '2026-11-28 00:00:00', '2026-11-28 00:00:00'),
  ('pet-spray', 'Pet Spray', 'Spray de 250 ml pensado para los espacios de tus mascotas.', 'hogar', NULL, 0, 1, 1, 50, '2026-11-28 00:00:00', '2026-11-28 00:00:00'),
  ('difusor-auto', 'Difusor para auto', 'Tu fragancia favorita colgando del espejo, en cada viaje.', 'auto-viaje', '/img/difusor-auto.webp', 1, 1, 1, 60, '2026-11-28 00:00:00', '2026-11-28 00:00:00'),
  ('difusor-spray-20', 'Difusor spray de bolsillo', 'Formato de 20 ml para la cartera, la oficina o el auto.', 'auto-viaje', NULL, 1, 1, 1, 70, '2026-11-28 00:00:00', '2026-11-28 00:00:00'),
  ('refil-home-spray', 'Refill Home Spray', 'Recarga tu home spray y reutiliza tu envase.', 'refil-esencias', NULL, 1, 1, 1, 80, '2026-11-28 00:00:00', '2026-11-28 00:00:00'),
  ('refil-difusor', 'Refill difusor ambiental', 'Recarga de 150 ml para tu difusor de varillas.', 'refil-esencias', NULL, 1, 1, 1, 90, '2026-11-28 00:00:00', '2026-11-28 00:00:00'),
  ('esencia-gotario', 'Esencia gotario', 'Esencia concentrada de 20 ml con gotario.', 'refil-esencias', NULL, 1, 1, 1, 100, '2026-11-28 00:00:00', '2026-11-28 00:00:00'),
  ('esencia-litro', 'Esencia para difusor', 'Un litro de esencia para difusor: ideal para negocios o recargas frecuentes.', 'refil-esencias', NULL, 1, 1, 1, 110, '2026-11-28 00:00:00', '2026-11-28 00:00:00'),
  ('pack-aura-esencial', 'Pack Aura Esencial', 'Home spray, difusor de varillas y aroma para auto.', 'packs', '/img/packs.webp', 0, 1, 1, 120, '2026-11-28 00:00:00', '2026-11-28 00:00:00'),
  ('pack-trio-aromas', 'Pack Trío de aromas', 'Tres home spray de 250 ml en aromas a elección.', 'packs', '/img/pack-trio.webp', 0, 1, 1, 130, '2026-11-28 00:00:00', '2026-11-28 00:00:00'),
  ('pack-suspiro-esencias', 'Pack Suspiro de Esencias', 'Home spray, vela aromática y difusor de varillas.', 'packs', '/img/pack-suspiro.webp', 0, 0, 1, 140, '2026-11-28 00:00:00', '2026-11-28 00:00:00'),
  ('pack-pasion-olfativa', 'Pack Pasión Olfativa', 'Home spray de 500 ml, vela aromática y difusor ámbar.', 'packs', '/img/pack-pasion.webp', 0, 0, 1, 150, '2026-11-28 00:00:00', '2026-11-28 00:00:00');

INSERT INTO `product_variants` (`product_id`, `id`, `label`, `price`, `regular_price`, `sort_order`) VALUES
  ('home-spray', '250', '250 ml', 9990, NULL, 0),
  ('home-spray', '500', '500 ml', 16990, NULL, 1),
  ('difusor-ambiental', '100', '100 ml', 13990, NULL, 0),
  ('difusor-ambiental', '150', '150 ml', 16990, NULL, 1),
  ('vela-soja', '100g', '100 g', 7990, NULL, 0),
  ('difusor-inteligente', '140', '140 ml', 55990, NULL, 0),
  ('pet-spray', '250', '250 ml', 9990, NULL, 0),
  ('difusor-auto', '8', '8 ml', 5990, NULL, 0),
  ('difusor-spray-20', '20', '20 ml', 2490, NULL, 0),
  ('refil-home-spray', '250', '250 ml', 8990, NULL, 0),
  ('refil-home-spray', '500', '500 ml', 14990, NULL, 1),
  ('refil-difusor', '150', '150 ml', 14990, NULL, 0),
  ('esencia-gotario', '20', '20 ml', 7990, NULL, 0),
  ('esencia-litro', '1l', '1 litro', 49990, NULL, 0),
  ('pack-aura-esencial', 'pack', 'Pack', 25900, 29970, 0),
  ('pack-trio-aromas', 'pack', 'Pack', 24900, 29970, 0),
  ('pack-suspiro-esencias', 'pack', 'Pack', 26900, 31970, 0),
  ('pack-pasion-olfativa', 'pack', 'Pack', 35900, 41970, 0);

INSERT INTO `products` (`id`, `name`, `description`, `category`, `image_url`, `aroma_required`, `in_stock`, `active`, `sort_order`) VALUES
  ('perfume-telas-por-mayor', 'Perfume para telas por mayor', 'Litros para tu emprendimiento o tu marca propia. Mientras más litros llevas, menos pagas por cada uno. Puedes combinar aromas.', 'refil-esencias', NULL, 1, 1, 1, 120);

INSERT INTO `product_variants` (`product_id`, `id`, `label`, `price`, `regular_price`, `price_tiers`, `max_qty`, `sort_order`) VALUES
  ('perfume-telas-por-mayor', '1l', '1 litro', 24900, NULL, '[{"min":5,"price":19900},{"min":10,"price":18500}]', 10, 0);

INSERT INTO `aromas` (`name`, `group_name`, `sort_order`) VALUES
  ('Limón de Capri', 'Cítricos y frescos', 10),
  ('Lima & Verbena', 'Cítricos y frescos', 20),
  ('Lima & Coco', 'Cítricos y frescos', 30),
  ('Pepino & Melón', 'Cítricos y frescos', 40),
  ('Eucalipto', 'Cítricos y frescos', 50),
  ('Aqua Marine', 'Cítricos y frescos', 60),
  ('Mango Tentación', 'Frutales', 70),
  ('Frambuesa & Pimienta Rosa', 'Frutales', 80),
  ('Frutos Rojos', 'Frutales', 90),
  ('Tutti Frutti', 'Frutales', 100),
  ('Maracuyá', 'Frutales', 110),
  ('Açaí', 'Frutales', 120),
  ('Cherry', 'Frutales', 130),
  ('Base de Rosas', 'Florales', 140),
  ('Peonías', 'Florales', 150),
  ('Lavanda', 'Florales', 160),
  ('Lavanda & Tilo', 'Florales', 170),
  ('Anthropology', 'Florales', 180),
  ('Vida Bella', 'Florales', 190),
  ('Vainilla & Coco', 'Dulces', 200),
  ('Almendras', 'Dulces', 210),
  ('Vainilla & Canela', 'Dulces', 220),
  ('Naranja Canela', 'Dulces', 230),
  ('Vainilla, Canela & Chocolate', 'Dulces', 240),
  ('Chocolate Menta', 'Dulces', 250),
  ('Galletas', 'Dulces', 260),
  ('Chicle', 'Dulces', 270);

-- Componentes con aroma de cada pack (el cliente elige un aroma por componente).
UPDATE `products` SET `aroma_slots` = '["Home spray","Difusor de varillas","Aroma para auto"]' WHERE `id` = 'pack-aura-esencial';
UPDATE `products` SET `aroma_slots` = '["Home spray 250 ml","Home spray 250 ml","Home spray 250 ml"]' WHERE `id` = 'pack-trio-aromas';
UPDATE `products` SET `aroma_slots` = '["Home spray","Vela aromática","Difusor de varillas"]' WHERE `id` = 'pack-suspiro-esencias';
UPDATE `products` SET `aroma_slots` = '["Home spray 500 ml","Vela aromática","Difusor ámbar"]' WHERE `id` = 'pack-pasion-olfativa';

COMMIT;
