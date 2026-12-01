-- Naqaa Honey: online orders, optional customer accounts, dashboard settings and phone notifications.

CREATE TABLE customers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  phone TEXT UNIQUE,            -- 07XXXXXXXX (a Google account can add it later)
  name TEXT,
  pass_hash TEXT,               -- pbkdf2$iterations$salt$hash
  google_sub TEXT UNIQUE,
  email TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE addresses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_id INTEGER NOT NULL,
  label TEXT,                   -- home, work...
  city TEXT NOT NULL,
  address TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX addresses_customer ON addresses (customer_id);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,  -- only the hash; the token itself lives in the customer's HttpOnly cookie
  customer_id INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_customer ON sessions (customer_id);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,          -- random code the customer tracks the order with
  created_at INTEGER NOT NULL,        -- ms
  updated_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'new', -- new | preparing | out | done | cancelled
  mode TEXT NOT NULL,                 -- delivery | pickup
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  city TEXT,
  address TEXT,
  location TEXT,                      -- optional Google Maps link
  pickup_day TEXT,                    -- YYYY-MM-DD
  pickup_time TEXT,
  note TEXT,
  items TEXT NOT NULL,                -- JSON: [{id, key, name, size, qty, price}]
  total REAL NOT NULL,
  ip_hash TEXT,
  customer_id INTEGER
);
CREATE INDEX orders_created ON orders (created_at DESC);
CREATE INDEX orders_status ON orders (status, created_at DESC);
CREATE INDEX orders_phone ON orders (phone, created_at);
CREATE INDEX orders_ip ON orders (ip_hash, created_at);
CREATE INDEX orders_customer ON orders (customer_id, created_at);

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
INSERT INTO settings (key, value) VALUES ('accepting', '1');

-- Rate limits for logins, sign-ups and orders.
CREATE TABLE attempts (
  k TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  reset_at INTEGER NOT NULL
);

-- Devices (phone, computer) that turned on new-order notifications in the dashboard.
CREATE TABLE push_subs (
  endpoint TEXT PRIMARY KEY,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  label TEXT,
  created_at INTEGER NOT NULL
);
