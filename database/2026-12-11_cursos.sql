-- =====================================================================
-- Migración: Mantenedor de Cursos (tabla `cursos`, cupos pagados en línea)
-- Ejecutar UNA sola vez en phpMyAdmin, sobre la base de datos de la tienda.
-- Si aparece "#1050 La tabla 'cursos' ya existe" o "#1060 Nombre duplicado de columna",
-- la migración ya estaba aplicada: no hay que hacer nada más.
--
-- Solo si se ejecutó una versión anterior que creó la tabla `events`, en vez de esto ejecutar:
--   RENAME TABLE `events` TO `cursos`;
--   ALTER TABLE `orders` DROP KEY `idx_orders_event`,
--     CHANGE `event_id` `curso_id` INT UNSIGNED NULL DEFAULT NULL COMMENT 'Curso (solo inscripciones)',
--     ADD KEY `idx_orders_curso` (`curso_id`, `status`);
-- =====================================================================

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

-- Las inscripciones son pedidos: delivery_method = 'curso', con el curso y la cantidad de cupos.
ALTER TABLE `orders`
  MODIFY `delivery_method` ENUM('envio','retiro','curso') NOT NULL COMMENT 'envio = por pagar; retiro = Machalí; curso = inscripción',
  ADD COLUMN `curso_id` INT UNSIGNED NULL DEFAULT NULL COMMENT 'Curso (solo inscripciones)' AFTER `total`,
  ADD COLUMN `seats` SMALLINT UNSIGNED NULL DEFAULT NULL COMMENT 'Cupos comprados (solo inscripciones)' AFTER `curso_id`,
  ADD KEY `idx_orders_curso` (`curso_id`, `status`);
