-- Migration: allow provider='vercel' in the users table.
--
-- APPLY THIS BEFORE setting VERCEL_APP_CLIENT_ID /
-- VERCEL_APP_CLIENT_SECRET in production. The Vercel sign-in button remains
-- hidden until both environment variables are configured.
--
-- Apply to D1 database arab-code-users:
--   wrangler d1 execute arab-code-users --remote --file=db/vercel-provider.sql
-- Or paste into the Cloudflare dashboard SQL console.
--
-- Existing rows are copied verbatim. No accounts are merged or deleted.
-- PRAGMA foreign_keys is disabled during the SQLite table rebuild so related
-- sessions and user data are not cascade-deleted. User-table triggers are
-- recreated below because DROP TABLE removes them.

PRAGMA foreign_keys = OFF;

BEGIN TRANSACTION;

CREATE TABLE users_new (
  id TEXT PRIMARY KEY NOT NULL,
  provider TEXT NOT NULL CHECK(provider IN ('email','google','github','vanitasx','discord','vercel')),
  subject_key TEXT NOT NULL UNIQUE,
  username_key TEXT UNIQUE,
  profile_box TEXT NOT NULL,
  password_hash TEXT,
  account_email_key TEXT,
  email_verified INTEGER NOT NULL CHECK(email_verified IN (0,1)),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK ((provider = 'email' AND password_hash IS NOT NULL AND username_key IS NOT NULL)
      OR (provider <> 'email' AND password_hash IS NULL AND username_key IS NULL))
);

INSERT INTO users_new (id, provider, subject_key, username_key, profile_box, password_hash, account_email_key, email_verified, created_at)
SELECT id, provider, subject_key, username_key, profile_box, password_hash, account_email_key, email_verified, created_at FROM users;

DROP TABLE users;
ALTER TABLE users_new RENAME TO users;

CREATE INDEX IF NOT EXISTS users_oauth_email_key ON users(account_email_key) WHERE provider IN ('google','github','vanitasx','discord','vercel');
CREATE INDEX IF NOT EXISTS users_pending_oauth_email_key ON users(id) WHERE provider IN ('google','github','vanitasx','discord','vercel');

-- Preserve password-reset invalidation after password changes.
CREATE TRIGGER IF NOT EXISTS reset_invalidate_on_password_change
AFTER UPDATE OF password_hash ON users
WHEN OLD.password_hash IS NOT NEW.password_hash
BEGIN
  DELETE FROM password_resets WHERE uid=NEW.id;
END;

COMMIT;

PRAGMA foreign_key_check;
PRAGMA foreign_keys = ON;
