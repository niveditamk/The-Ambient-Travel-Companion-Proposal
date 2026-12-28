-- Customer & Admin Portal Isolation Migration (0001_customer_admin_portals)
ALTER TABLE trips ADD COLUMN customer_id TEXT REFERENCES users(id);
ALTER TABLE recovery_plans ADD COLUMN customer_id TEXT REFERENCES users(id);
ALTER TABLE notifications ADD COLUMN customer_id TEXT REFERENCES users(id);
ALTER TABLE notifications ADD COLUMN is_read INTEGER NOT NULL DEFAULT 0;
ALTER TABLE recovery_expenses ADD COLUMN customer_id TEXT REFERENCES users(id);

CREATE INDEX IF NOT EXISTS trips_customer_id_idx ON trips(customer_id);
CREATE INDEX IF NOT EXISTS notifications_customer_id_idx ON notifications(customer_id);
CREATE INDEX IF NOT EXISTS recovery_plans_customer_id_idx ON recovery_plans(customer_id);

CREATE TABLE IF NOT EXISTS bookings (
  id TEXT PRIMARY KEY NOT NULL,
  customer_id TEXT NOT NULL REFERENCES users(id),
  trip_id TEXT NOT NULL REFERENCES trips(id),
  booking_reference TEXT NOT NULL,
  booking_type TEXT NOT NULL,
  provider TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'CONFIRMED',
  total_amount REAL NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  details_json TEXT,
  created_at INTEGER,
  updated_at INTEGER
);
CREATE INDEX IF NOT EXISTS bookings_customer_idx ON bookings(customer_id);
CREATE INDEX IF NOT EXISTS bookings_trip_idx ON bookings(trip_id);

CREATE TABLE IF NOT EXISTS ai_conversations (
  id TEXT PRIMARY KEY NOT NULL,
  customer_id TEXT NOT NULL REFERENCES users(id),
  trip_id TEXT REFERENCES trips(id),
  role TEXT NOT NULL,
  message TEXT NOT NULL,
  metadata_json TEXT,
  created_at INTEGER
);
CREATE INDEX IF NOT EXISTS ai_conversations_customer_idx ON ai_conversations(customer_id);
CREATE INDEX IF NOT EXISTS ai_conversations_trip_idx ON ai_conversations(trip_id);
