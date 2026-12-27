-- Apply after otp-codes.sql and signup-otp.sql.
-- Consuming a code deletes the proof in the same statement.
-- Preserve only the original 60-second resend deadline, separately per flow.
CREATE TABLE IF NOT EXISTS otp_resend_limits (
  flow TEXT NOT NULL, target TEXT NOT NULL, until_sec INTEGER NOT NULL,
  PRIMARY KEY(flow,target)
);
CREATE INDEX IF NOT EXISTS otp_resend_expiry ON otp_resend_limits(until_sec);
CREATE TRIGGER IF NOT EXISTS otp_codes_cooldown BEFORE INSERT ON otp_codes
WHEN EXISTS(SELECT 1 FROM otp_resend_limits WHERE flow='otp_codes' AND target=NEW.uid AND until_sec>unixepoch())
BEGIN
  SELECT RAISE(IGNORE);
END;
CREATE TRIGGER IF NOT EXISTS otp_codes_consume AFTER UPDATE OF consumed ON otp_codes
WHEN NEW.consumed=1
BEGIN
  INSERT OR REPLACE INTO otp_resend_limits(flow,target,until_sec)
    SELECT 'otp_codes', NEW.uid, NEW.issued+60 WHERE NEW.issued+60>unixepoch();
  DELETE FROM otp_codes WHERE uid=NEW.uid;
END;
CREATE TRIGGER IF NOT EXISTS otp_codes_cleanup AFTER INSERT ON otp_codes
BEGIN
  DELETE FROM otp_resend_limits WHERE rowid IN
    (SELECT rowid FROM otp_resend_limits WHERE until_sec<=unixepoch() ORDER BY until_sec LIMIT 40);
END;
CREATE TRIGGER IF NOT EXISTS signup_otps_cooldown BEFORE INSERT ON signup_otps
WHEN EXISTS(SELECT 1 FROM otp_resend_limits WHERE flow='signup_otps' AND target=NEW.subject AND until_sec>unixepoch())
BEGIN
  SELECT RAISE(IGNORE);
END;
CREATE TRIGGER IF NOT EXISTS signup_otps_consume AFTER UPDATE OF consumed ON signup_otps
WHEN NEW.consumed=1
BEGIN
  INSERT OR REPLACE INTO otp_resend_limits(flow,target,until_sec)
    SELECT 'signup_otps', NEW.subject, NEW.issued+60 WHERE NEW.issued+60>unixepoch();
  DELETE FROM signup_otps WHERE subject=NEW.subject;
END;
CREATE TRIGGER IF NOT EXISTS signup_otps_cleanup AFTER INSERT ON signup_otps
BEGIN
  DELETE FROM otp_resend_limits WHERE rowid IN
    (SELECT rowid FROM otp_resend_limits WHERE until_sec<=unixepoch() ORDER BY until_sec LIMIT 40);
END;
