-- At most 24 hourly slots per signal. Rows contain counts and time only.
CREATE TABLE IF NOT EXISTS platform_health_hourly (
  signal TEXT NOT NULL CHECK (signal IN ('activation_email', 'profile_media')),
  slot INTEGER NOT NULL CHECK (slot BETWEEN 0 AND 23),
  hour INTEGER NOT NULL CHECK (hour >= 0),
  attempts INTEGER NOT NULL CHECK (attempts BETWEEN 1 AND 1000000),
  failures INTEGER NOT NULL CHECK (failures BETWEEN 0 AND attempts),
  last_at INTEGER NOT NULL,
  last_failure_at INTEGER,
  PRIMARY KEY(signal, slot)
);
