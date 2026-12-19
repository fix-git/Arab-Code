CREATE TABLE IF NOT EXISTS oauth_clients (
 id TEXT PRIMARY KEY, owner_uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 name TEXT NOT NULL, redirect_uri TEXT NOT NULL, secret_hash TEXT NOT NULL,
 homepage TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '',
 show_details INTEGER NOT NULL DEFAULT 1 CHECK(show_details IN (0,1)),
 created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS oauth_clients_owner ON oauth_clients(owner_uid);
CREATE TABLE IF NOT EXISTS oauth_grants (
 client_id TEXT NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,
 uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, subject TEXT NOT NULL,
 epoch TEXT NOT NULL, active INTEGER NOT NULL CHECK(active IN (0,1)),
 granted_at INTEGER NOT NULL,
 PRIMARY KEY(client_id,uid), UNIQUE(client_id,subject)
);
CREATE INDEX IF NOT EXISTS oauth_grants_uid ON oauth_grants(uid,active);
CREATE TABLE IF NOT EXISTS oauth_codes (
 hash TEXT PRIMARY KEY, client_id TEXT NOT NULL, uid TEXT NOT NULL, epoch TEXT NOT NULL,
 challenge TEXT NOT NULL, expires_at INTEGER NOT NULL,
 FOREIGN KEY(client_id,uid) REFERENCES oauth_grants(client_id,uid) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS oauth_codes_expires ON oauth_codes(expires_at);
CREATE TABLE IF NOT EXISTS oauth_tokens (
 hash TEXT PRIMARY KEY, client_id TEXT NOT NULL, uid TEXT NOT NULL, epoch TEXT NOT NULL, expires_at INTEGER NOT NULL,
 FOREIGN KEY(client_id,uid) REFERENCES oauth_grants(client_id,uid) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS oauth_tokens_expires ON oauth_tokens(expires_at);
CREATE TRIGGER IF NOT EXISTS oauth_callback_changed AFTER UPDATE OF redirect_uri ON oauth_clients
 WHEN OLD.redirect_uri IS NOT NEW.redirect_uri
 BEGIN
  DELETE FROM oauth_codes WHERE client_id=NEW.id;
 END;
