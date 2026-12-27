-- Migration: pending signup OTPs (keyed by email subject, no account yet).
--
-- Additive only: one new table. Apply BEFORE deploying the app/worker build
-- that reads signup_otps.
--
-- Apply to the D1 database `arab-code-users`, e.g.:
--   wrangler d1 execute arab-code-users --remote --file=db/signup-otp.sql
-- or paste into the Cloudflare dashboard SQL console.

CREATE TABLE IF NOT EXISTS signup_otps (
  subject TEXT PRIMARY KEY,
  proof TEXT NOT NULL,
  issued INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  consumed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS signup_otp_expiry ON signup_otps(expires);
