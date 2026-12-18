-- Coarse browser/OS labels only: never store a raw user agent or IP.
CREATE TABLE IF NOT EXISTS session_devices (
  token_hash TEXT PRIMARY KEY NOT NULL REFERENCES sessions(token_hash) ON DELETE CASCADE,
  device TEXT NOT NULL
);
