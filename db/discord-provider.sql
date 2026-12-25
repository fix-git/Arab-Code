-- BLOCKED: DO NOT RUN THIS MIGRATION ON CLOUDFLARE D1.
--
-- The former implementation rebuilt the users table with DROP TABLE.
-- Production D1 has dependent tables with ON DELETE CASCADE. D1 does not
-- allow PRAGMA foreign_keys=OFF to disable those actions, and
-- PRAGMA defer_foreign_keys does not suppress ON DELETE CASCADE.
--
-- This file intentionally fails before any schema or data mutation.
-- A safe replacement must be designed and tested using a complete
-- export/restore or another non-destructive D1 migration strategy.
-- Do not remove this guard until that replacement has been independently
-- validated against the production schema and all dependent table counts.
--
-- No production database changes are performed by this file.

SELECT * FROM __ARAB_CODE_D1_PROVIDER_MIGRATION_BLOCKED__;
