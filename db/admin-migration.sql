-- Admin roles and verified-creator badges for an existing D1 database.
-- Apply this BEFORE deploying the updated db/worker.ts (see AUTH.md).
-- Fresh databases get both columns directly from schema.sql instead.
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin'));
ALTER TABLE creators ADD COLUMN verified INTEGER NOT NULL DEFAULT 0 CHECK(verified IN (0,1));

-- Cleanup (idempotent): remove the short-lived demo showcase accounts that
-- were briefly seeded here; the platform ships no demo or fake accounts.
DELETE FROM works WHERE uid LIKE 'demo:%';
DELETE FROM creators WHERE uid LIKE 'demo:%';
DELETE FROM users WHERE id LIKE 'demo:%';
