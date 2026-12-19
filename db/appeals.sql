CREATE TABLE IF NOT EXISTS appeal_sessions (
 token_hash TEXT PRIMARY KEY,
 uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS appeal_sessions_uid ON appeal_sessions(uid);
CREATE INDEX IF NOT EXISTS appeal_sessions_expiry ON appeal_sessions(expires_at);

CREATE TABLE IF NOT EXISTS appeal_cases (
 id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
 uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 scope TEXT NOT NULL CHECK(scope IN ('account','work')),
 target TEXT NOT NULL,
 action TEXT NOT NULL CHECK(action IN ('ban','hidden','deleted')),
 title TEXT NOT NULL DEFAULT '',
 active INTEGER NOT NULL DEFAULT 1 CHECK(active IN (0,1)),
 created INTEGER NOT NULL DEFAULT (unixepoch()*1000),
 message TEXT,
 filed INTEGER,
 decision TEXT CHECK(decision IN ('upheld','reconsidered')),
 reply TEXT,
 resolved INTEGER,
 resolver TEXT REFERENCES users(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS appeal_one_active ON appeal_cases(uid,scope,target) WHERE active=1;
CREATE INDEX IF NOT EXISTS appeal_cases_member ON appeal_cases(uid,created DESC);
CREATE INDEX IF NOT EXISTS appeal_cases_inbox ON appeal_cases(decision,filed DESC) WHERE filed IS NOT NULL;

CREATE TRIGGER IF NOT EXISTS appeal_record_ban_insert AFTER INSERT ON account_bans
BEGIN
 INSERT INTO appeal_cases(uid,scope,target,action) VALUES(NEW.uid,'account',NEW.uid,'ban');
END;
CREATE TRIGGER IF NOT EXISTS appeal_record_ban_update AFTER UPDATE OF until_ms ON account_bans
WHEN NEW.until_ms<>OLD.until_ms
BEGIN
 UPDATE appeal_cases SET active=0 WHERE uid=NEW.uid AND scope='account' AND active=1;
 INSERT INTO appeal_cases(uid,scope,target,action) VALUES(NEW.uid,'account',NEW.uid,'ban');
END;
CREATE TRIGGER IF NOT EXISTS appeal_retire_ban AFTER DELETE ON account_bans
BEGIN
 UPDATE appeal_cases SET active=0 WHERE uid=OLD.uid AND scope='account' AND active=1;
END;

CREATE TRIGGER IF NOT EXISTS appeal_record_work_insert AFTER INSERT ON work_reviews
WHEN NEW.state IN ('hidden','deleted')
BEGIN
 INSERT INTO appeal_cases(uid,scope,target,action,title)
 SELECT w.uid,'work',w.id,NEW.state,w.title FROM works w JOIN users u ON u.id=w.uid WHERE w.id=NEW.item;
END;
CREATE TRIGGER IF NOT EXISTS appeal_record_work_update AFTER UPDATE OF state ON work_reviews
WHEN NEW.state<>OLD.state
BEGIN
 UPDATE appeal_cases SET active=0 WHERE scope='work' AND target=NEW.item AND active=1;
 INSERT INTO appeal_cases(uid,scope,target,action,title)
 SELECT w.uid,'work',w.id,NEW.state,w.title FROM works w JOIN users u ON u.id=w.uid
 WHERE w.id=NEW.item AND NEW.state IN ('hidden','deleted');
END;
CREATE TRIGGER IF NOT EXISTS appeal_retire_work AFTER DELETE ON work_reviews
BEGIN
 UPDATE appeal_cases SET active=0 WHERE scope='work' AND target=OLD.item AND active=1;
END;

-- Backfill only currently enforceable, existing decisions.
INSERT OR IGNORE INTO appeal_cases(uid,scope,target,action)
SELECT uid,'account',uid,'ban' FROM account_bans WHERE until_ms=0 OR until_ms>unixepoch()*1000;
INSERT OR IGNORE INTO appeal_cases(uid,scope,target,action,title)
SELECT w.uid,'work',w.id,r.state,w.title FROM work_reviews r JOIN works w ON w.id=r.item
JOIN users u ON u.id=w.uid WHERE r.state IN ('hidden','deleted');
