-- Migration: author-pinned works (pinned = unixepoch ms when pinned, else 0).
--
-- Additive only: one column, no table rebuild, existing rows default to 0
-- (unpinned). Apply BEFORE deploying the app/worker build that reads
-- works.pinned; the previous build keeps working unchanged.
--
-- Apply to the D1 database `arab-code-users`, e.g.:
--   wrangler d1 execute arab-code-users --remote --file=db/pin-works.sql
-- or paste into the Cloudflare dashboard SQL console.
--
-- Rollback: leave the column in place (harmless) or drop it with a newer
-- SQLite: ALTER TABLE works DROP COLUMN pinned;

ALTER TABLE works ADD COLUMN pinned INTEGER NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS works_live ON works(live,pinned DESC,updated DESC);
