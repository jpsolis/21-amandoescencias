-- ============================================================================
-- Amando Esencias · Migración 2026-12-15: vitrina de Packs
-- ----------------------------------------------------------------------------
-- Sección "Packs" de la página: una tarjeta con imagen principal, 3 imágenes
-- secundarias (carrusel), título, descripción, precio opcional y botón a la
-- tienda. Se administra desde la intranet (Administrador de imágenes → Packs).
--
-- Cómo aplicarla en el hosting (cPanel → phpMyAdmin):
--   1. Selecciona la base de datos de la tienda.
--   2. Pestaña "SQL", pega este archivo completo y ejecuta.
-- Si dice "#1050 Table 'vitrina_packs' already exists", ya estaba aplicada.
-- ============================================================================

CREATE TABLE IF NOT EXISTS vitrina_packs (
  id           TINYINT UNSIGNED NOT NULL COMMENT 'Siempre 1: hay una sola vitrina',
  title        VARCHAR(100)  NOT NULL DEFAULT '',
  description  VARCHAR(1000) NOT NULL DEFAULT '',
  price        INT UNSIGNED  NULL DEFAULT NULL COMMENT 'CLP; NULL = no se muestra precio',
  price_note   VARCHAR(100)  NOT NULL DEFAULT '' COMMENT 'Ej: "desde", "por pack"',
  image_main   VARCHAR(300)  NULL DEFAULT NULL,
  image_2      VARCHAR(300)  NULL DEFAULT NULL,
  image_3      VARCHAR(300)  NULL DEFAULT NULL,
  image_4      VARCHAR(300)  NULL DEFAULT NULL,
  active       TINYINT(1)    NOT NULL DEFAULT 0 COMMENT 'Visible en la página',
  updated_at   DATETIME      NOT NULL,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
