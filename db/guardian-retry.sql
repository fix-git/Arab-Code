-- Only public, canonical target references. No source, message text or chat identifiers.
CREATE TABLE IF NOT EXISTS guardian_retry (
  kind TEXT NOT NULL CHECK(kind IN ('work','comment')),
  item TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  comment TEXT NOT NULL DEFAULT '',
  updated INTEGER NOT NULL DEFAULT 0,
  due INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  lease TEXT,
  PRIMARY KEY(kind,item,comment,updated)
);
CREATE INDEX IF NOT EXISTS guardian_retry_due ON guardian_retry(due,expires);
-- A rolling 24-hour aggregate. No IDs, content, or provider responses.
CREATE TABLE IF NOT EXISTS guardian_coverage (
  kind TEXT NOT NULL CHECK(kind IN ('work','comment','chat')),
  slot INTEGER NOT NULL CHECK(slot BETWEEN 0 AND 23),
  hour INTEGER NOT NULL,
  checked INTEGER NOT NULL DEFAULT 0,
  retrying INTEGER NOT NULL DEFAULT 0,
  missed INTEGER NOT NULL DEFAULT 0,
  limited INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(kind,slot)
);
