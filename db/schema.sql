CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY NOT NULL,
  provider TEXT NOT NULL CHECK(provider IN ('email','google','github')),
  subject_key TEXT NOT NULL UNIQUE,
  username_key TEXT UNIQUE,
  profile_box TEXT NOT NULL,
  password_hash TEXT,
  email_verified INTEGER NOT NULL CHECK(email_verified IN (0,1)),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK ((provider = 'email' AND password_hash IS NOT NULL AND username_key IS NOT NULL)
      OR (provider <> 'email' AND password_hash IS NULL AND username_key IS NULL))
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS sessions_by_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS request_limits (
  bucket TEXT PRIMARY KEY NOT NULL,
  hits INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS limits_expiry ON request_limits(expires_at);
