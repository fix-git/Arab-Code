CREATE TABLE IF NOT EXISTS support_staff (
  uid TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  added INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS support_messages (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  summary_box TEXT NOT NULL,
  message_box TEXT NOT NULL,
  received INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK(status IN ('new','read','resolved'))
);
CREATE INDEX IF NOT EXISTS support_messages_by_status ON support_messages(status,seq DESC);
-- A later moderator promotion does not restore old access to confidential mail.
CREATE TRIGGER IF NOT EXISTS support_revoke_demoted AFTER UPDATE OF role ON moderation_access
WHEN NEW.role<>'moderator'
BEGIN DELETE FROM support_staff WHERE uid=NEW.uid; END;
CREATE TRIGGER IF NOT EXISTS support_revoke_removed AFTER DELETE ON moderation_access
BEGIN DELETE FROM support_staff WHERE uid=OLD.uid; END;
