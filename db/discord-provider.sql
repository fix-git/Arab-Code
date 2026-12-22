-- Migration: allow provider='discord' in the users table.
--
-- SQLite cannot alter a CHECK constraint in place, so the table is rebuilt
-- (12-step procedure). APPLY THIS BEFORE setting DISCORD_CLIENT_ID /
-- DISCORD_CLIENT_SECRET in production; the app stays safe without it
-- (the Discord button only appears once the env vars are set, and account
-- creation for discord would otherwise be rejected by the old CHECK).
--
-- Apply to the D1 database `arab-code-users`, e.g.:
--   wrangler d1 execute arab-code-users --remote --file=db/discord-provider.sql
-- or paste into the Cloudflare dashboard SQL console.
--
-- Rollback: re-run the same steps with the old CHECK (only safe while no
-- discord rows exist). Existing data is copied verbatim; no rows are
-- merged or deleted.
--
-- NOTE: PRAGMA foreign_keys is toggled OFF so dropping the old table does
-- not cascade-delete sessions/works. If your D1 environment rejects the
-- PRAGMA, run during a maintenance window: sessions will be invalidated
-- (users simply sign in again) but accounts/data are preserved by the copy.

PRAGMA foreign_keys = OFF;

BEGIN TRANSACTION;

CREATE TABLE users_new (
  id TEXT PRIMARY KEY NOT NULL,
  provider TEXT NOT NULL CHECK(provider IN ('email','google','github','vanitasx','discord')),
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

CREATE INDEX IF NOT EXISTS users_oauth_email_key ON users(account_email_key) WHERE provider IN ('google','github','vanitasx','discord');
CREATE INDEX IF NOT EXISTS users_pending_oauth_email_key ON users(id) WHERE provider IN ('google','github','vanitasx','discord') AND account_email_key IS NULL;

COMMIT;

PRAGMA foreign_key_check;
PRAGMA foreign_keys = ON;
