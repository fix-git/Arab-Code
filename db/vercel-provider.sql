-- Safe additive migration for the production D1 users table.
--
-- IMPORTANT:
-- Do not rebuild or DROP users here. D1 enforces foreign keys and ON DELETE
-- CASCADE actions even when foreign-key checks are deferred. Rebuilding users
-- this way would delete dependent sessions and account data.
--
-- The current production schema already has account_email_key and provider
-- indexes. Its provider CHECK constraint predates discord, vanitasx and vercel;
-- db/account-email-unique.ts scopes PRAGMA ignore_check_constraints to a
-- single atomic D1 batch for those provider inserts.
--
-- This unique expression index makes one normalized mailbox globally unique:
-- email accounts use subject_key; OAuth accounts use account_email_key.
-- Apply only after verifying the preflight query below returns zero groups.
--
-- Preflight (must return duplicate_email_groups = 0):
-- SELECT COUNT(*) AS duplicate_email_groups FROM (
--   SELECT CASE WHEN provider='email' THEN subject_key ELSE account_email_key END AS email_key
--   FROM users
--   WHERE provider='email' OR account_email_key IS NOT NULL
--   GROUP BY email_key HAVING COUNT(*) > 1
-- );
--
-- The existing reset_invalidate_on_password_change trigger and all foreign-key
-- relationships remain attached to the original users table.

CREATE UNIQUE INDEX IF NOT EXISTS users_one_account_per_email ON users(
  CASE WHEN provider='email' THEN subject_key ELSE account_email_key END
) WHERE provider='email' OR account_email_key IS NOT NULL;
