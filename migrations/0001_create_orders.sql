-- Pedidos de la tienda Amando Esencias.
CREATE TABLE IF NOT EXISTS orders (
  id               TEXT PRIMARY KEY,          -- UUID, también es external_reference en Mercado Pago
  created_at       TEXT NOT NULL,
  updated_at       TEXT NOT NULL,
  status           TEXT NOT NULL,             -- pending | approved | in_process | rejected | cancelled | refunded | amount_mismatch | error
  customer_name    TEXT NOT NULL,
  email            TEXT NOT NULL,
  phone            TEXT NOT NULL,
  delivery_method  TEXT NOT NULL,             -- envio (por pagar) | retiro (Machalí)
  region           TEXT,
  comuna           TEXT,
  address          TEXT,
  notes            TEXT,
  items_json       TEXT NOT NULL,             -- líneas con título, aroma, cantidad y precio calculado en el servidor
  total            INTEGER NOT NULL,          -- CLP, solo productos (envío por pagar)
  mp_preference_id TEXT,
  payment_id       TEXT,
  payment_status   TEXT
);

CREATE INDEX IF NOT EXISTS idx_orders_status_created ON orders (status, created_at);
