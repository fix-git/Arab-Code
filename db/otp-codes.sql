-- Migration: passwordless OTP sign-in codes.
--
-- Additive only: one new table, no changes to existing tables or data.
-- Apply BEFORE deploying the app/worker build that reads otp_codes.
--
-- Apply to the D1 database `arab-code-users`, e.g.:
--   wrangler d1 execute arab-code-users --remote --file=db/otp-codes.sql
-- or paste into the Cloudflare dashboard SQL console.

CREATE TABLE IF NOT EXISTS otp_codes (
  uid TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  proof TEXT NOT NULL,
  issued INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  consumed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS otp_expiry ON otp_codes(expires);
