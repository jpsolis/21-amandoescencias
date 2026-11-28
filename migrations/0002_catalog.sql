-- Catálogo administrable (productos, formatos y aromas) + datos iniciales del catálogo 2025.
CREATE TABLE IF NOT EXISTS products (
  id             TEXT PRIMARY KEY,           -- slug, ej: home-spray
  name           TEXT NOT NULL,
  description    TEXT NOT NULL DEFAULT '',
  category       TEXT NOT NULL,              -- hogar | auto-viaje | refil-esencias | packs
  image_url      TEXT,                       -- /img/... (estática) o /media/... (subida en el administrador)
  aroma_required INTEGER NOT NULL DEFAULT 0,
  in_stock       INTEGER NOT NULL DEFAULT 1,
  active         INTEGER NOT NULL DEFAULT 1, -- 0 = oculto en la tienda
  sort_order     INTEGER NOT NULL DEFAULT 0,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS product_variants (
  product_id     TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  id             TEXT NOT NULL,              -- código del formato dentro del producto, ej: 250
  label          TEXT NOT NULL,              -- ej: 250 ml
  price          INTEGER NOT NULL,           -- CLP
  regular_price  INTEGER,                    -- precio normal si está en oferta
  sort_order     INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (product_id, id)
);

CREATE TABLE IF NOT EXISTS aromas (
  name           TEXT PRIMARY KEY,
  group_name     TEXT NOT NULL,
  sort_order     INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS login_attempts (
  ip             TEXT NOT NULL,
  ts             INTEGER NOT NULL             -- epoch ms de cada intento fallido
);
CREATE INDEX IF NOT EXISTS idx_login_attempts_ip_ts ON login_attempts (ip, ts);

INSERT INTO products (id, name, description, category, image_url, aroma_required, in_stock, active, sort_order, created_at, updated_at) VALUES ('home-spray', 'Home Spray', 'Perfuma ambientes, cortinas y textiles al instante.', 'hogar', '/img/home-spray.webp', 1, 1, 1, 10, '2026-11-28T00:00:00.000Z', '2026-11-28T00:00:00.000Z');
INSERT INTO product_variants (product_id, id, label, price, regular_price, sort_order) VALUES ('home-spray', '250', '250 ml', 9990, NULL, 0);
INSERT INTO product_variants (product_id, id, label, price, regular_price, sort_order) VALUES ('home-spray', '500', '500 ml', 16990, NULL, 1);
INSERT INTO products (id, name, description, category, image_url, aroma_required, in_stock, active, sort_order, created_at, updated_at) VALUES ('difusor-ambiental', 'Difusor de varillas', 'Aroma continuo y elegante para livings, dormitorios y recepciones.', 'hogar', '/img/difusor-varillas.webp', 1, 1, 1, 20, '2026-11-28T00:00:00.000Z', '2026-11-28T00:00:00.000Z');
INSERT INTO product_variants (product_id, id, label, price, regular_price, sort_order) VALUES ('difusor-ambiental', '100', '100 ml', 13990, NULL, 0);
INSERT INTO product_variants (product_id, id, label, price, regular_price, sort_order) VALUES ('difusor-ambiental', '150', '150 ml', 16990, NULL, 1);
INSERT INTO products (id, name, description, category, image_url, aroma_required, in_stock, active, sort_order, created_at, updated_at) VALUES ('vela-soja', 'Vela de soja', 'Vela aromática de cera de soja de 100 g.', 'hogar', '/img/velas.webp', 1, 0, 1, 30, '2026-11-28T00:00:00.000Z', '2026-11-28T00:00:00.000Z');
INSERT INTO product_variants (product_id, id, label, price, regular_price, sort_order) VALUES ('vela-soja', '100g', '100 g', 7990, NULL, 0);
INSERT INTO products (id, name, description, category, image_url, aroma_required, in_stock, active, sort_order, created_at, updated_at) VALUES ('difusor-inteligente', 'Difusor inteligente', 'Difusor de 140 ml para aromatizar espacios amplios de forma continua.', 'hogar', NULL, 0, 1, 1, 40, '2026-11-28T00:00:00.000Z', '2026-11-28T00:00:00.000Z');
INSERT INTO product_variants (product_id, id, label, price, regular_price, sort_order) VALUES ('difusor-inteligente', '140', '140 ml', 55990, NULL, 0);
INSERT INTO products (id, name, description, category, image_url, aroma_required, in_stock, active, sort_order, created_at, updated_at) VALUES ('pet-spray', 'Pet Spray', 'Spray de 250 ml pensado para los espacios de tus mascotas.', 'hogar', NULL, 0, 1, 1, 50, '2026-11-28T00:00:00.000Z', '2026-11-28T00:00:00.000Z');
INSERT INTO product_variants (product_id, id, label, price, regular_price, sort_order) VALUES ('pet-spray', '250', '250 ml', 9990, NULL, 0);
INSERT INTO products (id, name, description, category, image_url, aroma_required, in_stock, active, sort_order, created_at, updated_at) VALUES ('difusor-auto', 'Difusor para auto', 'Tu fragancia favorita colgando del espejo, en cada viaje.', 'auto-viaje', '/img/difusor-auto.webp', 1, 1, 1, 60, '2026-11-28T00:00:00.000Z', '2026-11-28T00:00:00.000Z');
INSERT INTO product_variants (product_id, id, label, price, regular_price, sort_order) VALUES ('difusor-auto', '8', '8 ml', 5990, NULL, 0);
INSERT INTO products (id, name, description, category, image_url, aroma_required, in_stock, active, sort_order, created_at, updated_at) VALUES ('difusor-spray-20', 'Difusor spray de bolsillo', 'Formato de 20 ml para la cartera, la oficina o el auto.', 'auto-viaje', NULL, 1, 1, 1, 70, '2026-11-28T00:00:00.000Z', '2026-11-28T00:00:00.000Z');
INSERT INTO product_variants (product_id, id, label, price, regular_price, sort_order) VALUES ('difusor-spray-20', '20', '20 ml', 2490, NULL, 0);
INSERT INTO products (id, name, description, category, image_url, aroma_required, in_stock, active, sort_order, created_at, updated_at) VALUES ('refil-home-spray', 'Refil Home Spray', 'Recarga tu home spray y reutiliza tu envase.', 'refil-esencias', NULL, 1, 1, 1, 80, '2026-11-28T00:00:00.000Z', '2026-11-28T00:00:00.000Z');
INSERT INTO product_variants (product_id, id, label, price, regular_price, sort_order) VALUES ('refil-home-spray', '250', '250 ml', 8990, NULL, 0);
INSERT INTO product_variants (product_id, id, label, price, regular_price, sort_order) VALUES ('refil-home-spray', '500', '500 ml', 14990, NULL, 1);
INSERT INTO products (id, name, description, category, image_url, aroma_required, in_stock, active, sort_order, created_at, updated_at) VALUES ('refil-difusor', 'Refil difusor ambiental', 'Recarga de 150 ml para tu difusor de varillas.', 'refil-esencias', NULL, 1, 1, 1, 90, '2026-11-28T00:00:00.000Z', '2026-11-28T00:00:00.000Z');
INSERT INTO product_variants (product_id, id, label, price, regular_price, sort_order) VALUES ('refil-difusor', '150', '150 ml', 14990, NULL, 0);
INSERT INTO products (id, name, description, category, image_url, aroma_required, in_stock, active, sort_order, created_at, updated_at) VALUES ('esencia-gotario', 'Esencia gotario', 'Esencia concentrada de 20 ml con gotario.', 'refil-esencias', NULL, 1, 1, 1, 100, '2026-11-28T00:00:00.000Z', '2026-11-28T00:00:00.000Z');
INSERT INTO product_variants (product_id, id, label, price, regular_price, sort_order) VALUES ('esencia-gotario', '20', '20 ml', 7990, NULL, 0);
INSERT INTO products (id, name, description, category, image_url, aroma_required, in_stock, active, sort_order, created_at, updated_at) VALUES ('esencia-litro', 'Esencia para difusor', 'Un litro de esencia para difusor: ideal para negocios o recargas frecuentes.', 'refil-esencias', NULL, 1, 1, 1, 110, '2026-11-28T00:00:00.000Z', '2026-11-28T00:00:00.000Z');
INSERT INTO product_variants (product_id, id, label, price, regular_price, sort_order) VALUES ('esencia-litro', '1l', '1 litro', 49990, NULL, 0);
INSERT INTO products (id, name, description, category, image_url, aroma_required, in_stock, active, sort_order, created_at, updated_at) VALUES ('pack-aura-esencial', 'Pack Aura Esencial', 'Home spray, difusor de varillas y aroma para auto.', 'packs', '/img/packs.webp', 0, 1, 1, 120, '2026-11-28T00:00:00.000Z', '2026-11-28T00:00:00.000Z');
INSERT INTO product_variants (product_id, id, label, price, regular_price, sort_order) VALUES ('pack-aura-esencial', 'pack', 'Pack', 25900, 29970, 0);
INSERT INTO products (id, name, description, category, image_url, aroma_required, in_stock, active, sort_order, created_at, updated_at) VALUES ('pack-trio-aromas', 'Pack Trío de aromas', 'Tres home spray de 250 ml en aromas a elección.', 'packs', '/img/pack-trio.webp', 0, 1, 1, 130, '2026-11-28T00:00:00.000Z', '2026-11-28T00:00:00.000Z');
INSERT INTO product_variants (product_id, id, label, price, regular_price, sort_order) VALUES ('pack-trio-aromas', 'pack', 'Pack', 24900, 29970, 0);
INSERT INTO products (id, name, description, category, image_url, aroma_required, in_stock, active, sort_order, created_at, updated_at) VALUES ('pack-suspiro-esencias', 'Pack Suspiro de Esencias', 'Home spray, vela aromática y difusor de varillas.', 'packs', '/img/pack-suspiro.webp', 0, 0, 1, 140, '2026-11-28T00:00:00.000Z', '2026-11-28T00:00:00.000Z');
INSERT INTO product_variants (product_id, id, label, price, regular_price, sort_order) VALUES ('pack-suspiro-esencias', 'pack', 'Pack', 26900, 31970, 0);
INSERT INTO products (id, name, description, category, image_url, aroma_required, in_stock, active, sort_order, created_at, updated_at) VALUES ('pack-pasion-olfativa', 'Pack Pasión Olfativa', 'Home spray de 500 ml, vela aromática y difusor ámbar.', 'packs', '/img/pack-pasion.webp', 0, 0, 1, 150, '2026-11-28T00:00:00.000Z', '2026-11-28T00:00:00.000Z');
INSERT INTO product_variants (product_id, id, label, price, regular_price, sort_order) VALUES ('pack-pasion-olfativa', 'pack', 'Pack', 35900, 41970, 0);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Limón de Capri', 'Cítricos y frescos', 10);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Lima & Verbena', 'Cítricos y frescos', 20);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Lima & Coco', 'Cítricos y frescos', 30);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Pepino & Melón', 'Cítricos y frescos', 40);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Eucalipto', 'Cítricos y frescos', 50);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Aqua Marine', 'Cítricos y frescos', 60);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Mango Tentación', 'Frutales', 70);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Frambuesa & Pimienta Rosa', 'Frutales', 80);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Frutos Rojos', 'Frutales', 90);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Tutti Frutti', 'Frutales', 100);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Maracuyá', 'Frutales', 110);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Açaí', 'Frutales', 120);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Cherry', 'Frutales', 130);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Base de Rosas', 'Florales', 140);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Peonías', 'Florales', 150);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Lavanda', 'Florales', 160);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Lavanda & Tilo', 'Florales', 170);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Anthropology', 'Florales', 180);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Vida Bella', 'Florales', 190);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Vainilla & Coco', 'Dulces', 200);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Almendras', 'Dulces', 210);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Vainilla & Canela', 'Dulces', 220);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Naranja Canela', 'Dulces', 230);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Vainilla, Canela & Chocolate', 'Dulces', 240);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Chocolate Menta', 'Dulces', 250);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Galletas', 'Dulces', 260);
INSERT INTO aromas (name, group_name, sort_order) VALUES ('Chicle', 'Dulces', 270);
