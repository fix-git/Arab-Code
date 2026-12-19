CREATE TABLE IF NOT EXISTS password_resets (
  uid TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  proof TEXT NOT NULL,
  issued INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  replacement TEXT
);
CREATE INDEX IF NOT EXISTS resets_expiry ON password_resets(expires);
-- Password replacement, single-use consumption and session revocation are
-- all part of the same SQLite statement, not separate network calls.
CREATE TRIGGER IF NOT EXISTS reset_password_consume AFTER UPDATE OF replacement ON password_resets
WHEN NEW.replacement IS NOT NULL
BEGIN
  UPDATE users SET password_hash=NEW.replacement WHERE id=NEW.uid AND provider='email' AND email_verified=1;
  DELETE FROM sessions WHERE user_id=NEW.uid;
  DELETE FROM appeal_sessions WHERE uid=NEW.uid;
  DELETE FROM password_resets WHERE uid=NEW.uid;
END;
-- A normal change invalidates any previously requested recovery code.
CREATE TRIGGER IF NOT EXISTS reset_invalidate_on_password_change AFTER UPDATE OF password_hash ON users
WHEN OLD.password_hash IS NOT NEW.password_hash
BEGIN
  DELETE FROM password_resets WHERE uid=NEW.id;
END;
