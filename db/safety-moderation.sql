CREATE TABLE IF NOT EXISTS account_bans(uid TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, until_ms INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS private_warnings(id INTEGER PRIMARY KEY, uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, message TEXT NOT NULL, created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS warnings_uid ON private_warnings(uid,created);
CREATE TABLE IF NOT EXISTS safety_config(singleton INTEGER PRIMARY KEY CHECK(singleton=1), premoderation INTEGER NOT NULL CHECK(premoderation IN (0,1)));
CREATE TABLE IF NOT EXISTS work_reviews(item TEXT PRIMARY KEY REFERENCES works(id) ON DELETE CASCADE, state TEXT NOT NULL CHECK(state IN ('pending','hidden','deleted','approved')), notice TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS comment_reviews(id TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, item TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE, parent TEXT NOT NULL, message TEXT NOT NULL, created INTEGER NOT NULL, state TEXT NOT NULL CHECK(state IN ('pending','approved')));
CREATE TABLE IF NOT EXISTS safety_reports(id TEXT PRIMARY KEY, item TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE, comment TEXT NOT NULL DEFAULT '', reason TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('open','closed')), created INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS safety_report_open ON safety_reports(item,comment) WHERE state='open';

CREATE TRIGGER IF NOT EXISTS safety_work_new AFTER INSERT ON works
WHEN NEW.live=1 AND (SELECT premoderation FROM safety_config WHERE singleton=1)=1
BEGIN
  INSERT INTO work_reviews(item,state) VALUES(NEW.id,'pending') ON CONFLICT(item) DO UPDATE SET state='pending';
  UPDATE works SET live=0 WHERE id=NEW.id;
END;
CREATE TRIGGER IF NOT EXISTS safety_work_edit AFTER UPDATE ON works
WHEN NEW.live=1 AND (NEW.updated<>OLD.updated OR NEW.source<>OLD.source OR NEW.title<>OLD.title OR NEW.summary<>OLD.summary OR NEW.kind<>OLD.kind OR NEW.price<>OLD.price OR NEW.tech<>OLD.tech)
 AND ((SELECT premoderation FROM safety_config WHERE singleton=1)=1
   OR EXISTS(SELECT 1 FROM work_reviews WHERE item=NEW.id AND state='pending'))
BEGIN
  INSERT INTO work_reviews(item,state) VALUES(NEW.id,'pending') ON CONFLICT(item) DO UPDATE SET state='pending';
  UPDATE works SET live=0 WHERE id=NEW.id;
END;
CREATE TRIGGER IF NOT EXISTS safety_work_visibility AFTER INSERT ON work_reviews
WHEN NEW.state IN ('hidden','deleted') BEGIN UPDATE works SET live=0 WHERE id=NEW.item; END;
CREATE TRIGGER IF NOT EXISTS safety_work_decision AFTER UPDATE OF state ON work_reviews
WHEN NEW.state IN ('hidden','deleted','approved')
BEGIN UPDATE works SET live=CASE WHEN NEW.state='approved' THEN 1 ELSE 0 END WHERE id=NEW.item; END;

CREATE TRIGGER IF NOT EXISTS safety_comment_publish AFTER INSERT ON comment_reviews
WHEN NEW.state='approved'
BEGIN
 INSERT INTO interactions(id,uid,target,kind,message,stamp) VALUES(NEW.id,NEW.uid,NEW.item,'comment',NEW.message,NEW.created);
 INSERT INTO comment_links(child,parent) SELECT NEW.id,NEW.parent WHERE NEW.parent<>'';
 DELETE FROM comment_reviews WHERE id=NEW.id;
END;
CREATE TRIGGER IF NOT EXISTS safety_comment_approve AFTER UPDATE OF state ON comment_reviews
WHEN NEW.state='approved'
BEGIN
 INSERT INTO interactions(id,uid,target,kind,message,stamp) VALUES(NEW.id,NEW.uid,NEW.item,'comment',NEW.message,NEW.created);
 INSERT INTO comment_links(child,parent) SELECT NEW.id,NEW.parent WHERE NEW.parent<>'';
 DELETE FROM comment_reviews WHERE id=NEW.id;
END;
CREATE TRIGGER IF NOT EXISTS safety_revoke_banned_insert AFTER INSERT ON account_bans
BEGIN DELETE FROM sessions WHERE user_id=NEW.uid; END;
CREATE TRIGGER IF NOT EXISTS safety_revoke_banned_update AFTER UPDATE ON account_bans
BEGIN DELETE FROM sessions WHERE user_id=NEW.uid; END;
CREATE TRIGGER IF NOT EXISTS safety_work_unpublish AFTER UPDATE OF live ON works
WHEN OLD.live=1 AND NEW.live=0
BEGIN DELETE FROM work_reviews WHERE item=NEW.id AND state='approved'; END;

CREATE TRIGGER IF NOT EXISTS safety_work_notice_insert AFTER INSERT ON work_reviews
WHEN NEW.state IN ('hidden','deleted') AND NEW.notice<>''
BEGIN
  INSERT INTO private_warnings(uid,message,created)
  SELECT uid,NEW.notice,unixepoch()*1000 FROM works WHERE id=NEW.item AND uid IS NOT NULL;
END;
CREATE TRIGGER IF NOT EXISTS safety_work_notice_update AFTER UPDATE OF state ON work_reviews
WHEN NEW.state IN ('hidden','deleted') AND NEW.notice<>'' AND NEW.state<>OLD.state
BEGIN
  INSERT INTO private_warnings(uid,message,created)
  SELECT uid,NEW.notice,unixepoch()*1000 FROM works WHERE id=NEW.item AND uid IS NOT NULL;
END;
