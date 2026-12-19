-- The Worker writes the decision and this audit row in the same D1 batch.
CREATE TABLE IF NOT EXISTS admin_audit (
  id INTEGER PRIMARY KEY,
  actor_uid TEXT NOT NULL,
  actor_handle TEXT NOT NULL,
  actor_role TEXT NOT NULL CHECK(actor_role IN ('owner','moderator')),
  action TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS admin_audit_target ON admin_audit(target,id DESC);
