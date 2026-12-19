-- Guardian reports only contain a canonical target and category. The caller's
-- fingerprint is used for the deterministic id but is not stored separately.
CREATE TABLE IF NOT EXISTS guardian_reports (
  id TEXT PRIMARY KEY NOT NULL,
  uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK(kind IN ('work','comment','chat')),
  item TEXT NOT NULL DEFAULT '',
  comment TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL CHECK(category IN ('abuse','threat','hate','sexual_exploitation','fraud','doxxing')),
  state TEXT NOT NULL CHECK(state IN ('open','closed')),
  created INTEGER NOT NULL,
  CHECK((kind='work' AND item<>'' AND comment='') OR
        (kind='comment' AND item<>'' AND comment<>'') OR
        (kind='chat' AND item='' AND comment=''))
);
CREATE UNIQUE INDEX IF NOT EXISTS guardian_report_open_target
  ON guardian_reports(kind,uid,item,comment) WHERE state='open';
CREATE INDEX IF NOT EXISTS guardian_report_state_created ON guardian_reports(state,created DESC);
CREATE INDEX IF NOT EXISTS guardian_report_by_subject ON guardian_reports(uid,created DESC);
