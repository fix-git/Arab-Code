CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY NOT NULL,
  provider TEXT NOT NULL CHECK(provider IN ('email','google','github')),
  subject_key TEXT NOT NULL UNIQUE,
  username_key TEXT UNIQUE,
  profile_box TEXT NOT NULL,
  password_hash TEXT,
  email_verified INTEGER NOT NULL CHECK(email_verified IN (0,1)),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK ((provider = 'email' AND password_hash IS NOT NULL AND username_key IS NOT NULL)
      OR (provider <> 'email' AND password_hash IS NULL AND username_key IS NULL))
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
-- Coarse browser/OS labels only: never store a raw user agent or IP.
CREATE TABLE IF NOT EXISTS session_devices (
  token_hash TEXT PRIMARY KEY NOT NULL REFERENCES sessions(token_hash) ON DELETE CASCADE,
  device TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_by_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS request_limits (
  bucket TEXT PRIMARY KEY NOT NULL,
  hits INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS limits_expiry ON request_limits(expires_at);

-- The login profile is never reused as a public profile.
CREATE TABLE IF NOT EXISTS creators (
  uid TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  handle TEXT UNIQUE NOT NULL, display_name TEXT NOT NULL DEFAULT '',
  profile_links TEXT NOT NULL DEFAULT '{"sites":[],"social":[]}', bio TEXT NOT NULL DEFAULT '', seen INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS works (
  id TEXT PRIMARY KEY, uid TEXT REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, title TEXT NOT NULL, summary TEXT NOT NULL DEFAULT '',
  tech TEXT NOT NULL, source TEXT NOT NULL DEFAULT '', price INTEGER NOT NULL DEFAULT 0,
  live INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS works_live ON works(live,updated DESC);
CREATE INDEX IF NOT EXISTS works_owner ON works(uid,updated DESC);
CREATE TABLE IF NOT EXISTS interactions (
  id TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
  kind TEXT NOT NULL, message TEXT NOT NULL DEFAULT '', stamp INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS by_work ON interactions(target,kind,stamp);
CREATE INDEX IF NOT EXISTS by_actor ON interactions(uid,kind,stamp);
CREATE TABLE IF NOT EXISTS comment_links (
  child TEXT PRIMARY KEY REFERENCES interactions(id) ON DELETE CASCADE,
  parent TEXT NOT NULL REFERENCES interactions(id) ON DELETE CASCADE,
  CHECK (child <> parent)
);
CREATE INDEX IF NOT EXISTS comment_parent ON comment_links(parent);
CREATE TABLE IF NOT EXISTS comment_hearts (
  comment TEXT NOT NULL REFERENCES interactions(id) ON DELETE CASCADE,
  uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  PRIMARY KEY(comment,uid)
);
CREATE INDEX IF NOT EXISTS heart_actor ON comment_hearts(uid);
CREATE TABLE IF NOT EXISTS follows (
  uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stamp INTEGER NOT NULL, PRIMARY KEY(uid,target)
);
CREATE TABLE IF NOT EXISTS team_followers (
  uid TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  stamp INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS by_creator ON follows(target,stamp);
INSERT OR IGNORE INTO works(id,kind,title,tech,live) VALUES
 ('dunes','component','Moving dunes','Canvas · TypeScript',1),
 ('orbit','web','Orbit','HTML · CSS',1),
 ('timer','component','Focus timer','React · TypeScript',1),
 ('palette','component','Palette generator','React · CSS',1);

INSERT OR IGNORE INTO works(id,kind,title,tech,live,source) VALUES
 ('journal','project','Travel journal','HTML · CSS',1,'[{"name":"index.html","code":"<main>\n  <div>FIELD NOTES &nbsp; / &nbsp; 01</div>\n  <h1>Wadi Rum</h1>\n  <p>A night under a sky full of stars.</p>\n</main>"},{"name":"style.css","code":"body {\n  margin: 0;\n  display: grid;\n  place-items: center;\n  font: 16px system-ui;\n  color: #fee7cc;\n  min-height: 100vh;\n  background: linear-gradient(12deg, #43201b 35%, transparent 35%),\n    linear-gradient(-17deg, #95422d 43%, transparent 43%),\n    radial-gradient(circle at 72% 33%, #f9bd71 13%, transparent 13.3%),\n    linear-gradient(#2c2240, #ec875f);\n}\nmain { width: 82%; }\nh1 { font: bold 10vw Georgia; margin: 0; }\ndiv { letter-spacing: 3px; font-size: 11px; }"}]'),
 ('currency','snippet','Currency formatter','JavaScript',1,'[{"name":"money.js","code":"function money(value, currency = \"EGP\", locale = \"ar-EG\") {\n  return new Intl.NumberFormat(locale, {\n    style: \"currency\",\n    currency\n  }).format(value);\n}\nconsole.log(money(49.95));\nconsole.log(money(49.95, \"USD\", \"en-US\"));"}]');

CREATE TABLE IF NOT EXISTS profile_images (
  uid TEXT NOT NULL REFERENCES creators(uid) ON DELETE CASCADE,
  slot TEXT NOT NULL CHECK(slot IN ('avatar','cover')),
  url TEXT NOT NULL UNIQUE,
  delete_box TEXT NOT NULL,
  PRIMARY KEY(uid,slot)
);
CREATE TABLE IF NOT EXISTS profile_removals (
  box TEXT PRIMARY KEY NOT NULL,
  due INTEGER NOT NULL DEFAULT 0
);
CREATE TRIGGER IF NOT EXISTS profile_after_delete
AFTER DELETE ON profile_images WHEN OLD.delete_box<>''
BEGIN
  INSERT OR IGNORE INTO profile_removals(box) VALUES(OLD.delete_box);
END;
CREATE TRIGGER IF NOT EXISTS profile_after_update
AFTER UPDATE ON profile_images WHEN OLD.url <> NEW.url AND OLD.delete_box<>''
BEGIN
  INSERT OR IGNORE INTO profile_removals(box) VALUES(OLD.delete_box);
END;
CREATE TABLE IF NOT EXISTS member_settings (
  uid TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  notify_replies INTEGER NOT NULL DEFAULT 1 CHECK(notify_replies IN (0,1)),
  notify_likes INTEGER NOT NULL DEFAULT 1 CHECK(notify_likes IN (0,1)),
  notify_follows INTEGER NOT NULL DEFAULT 1 CHECK(notify_follows IN (0,1)),
  mute_agents INTEGER NOT NULL DEFAULT 0 CHECK(mute_agents IN (0,1)),
  comment_policy TEXT NOT NULL DEFAULT 'everyone' CHECK(comment_policy IN ('everyone','followers','only_me')),
  following_visibility TEXT NOT NULL DEFAULT 'everyone' CHECK(following_visibility IN ('everyone','only_me'))
);
-- No seed owner and no legacy staff migration: ownership is verified-email bound.
CREATE TABLE IF NOT EXISTS moderation_access (
  uid TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('member','moderator')),
  verification TEXT NOT NULL DEFAULT 'none' CHECK(verification IN ('none','standard','pro'))
);
-- Latest fresh Google OAuth owner attestation; access also requires its live session.
CREATE TABLE IF NOT EXISTS moderation_google_proof (
  uid TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  owner_key TEXT NOT NULL
);
-- The built-in Arab Code profile is virtual, not an authentication identity.
CREATE TABLE IF NOT EXISTS official_team_settings (
  singleton INTEGER PRIMARY KEY NOT NULL CHECK(singleton = 1),
  verification TEXT NOT NULL DEFAULT 'none' CHECK(verification IN ('none','standard','pro'))
);
-- One row per in-flight profile slot. Never store photo bytes here.
CREATE TABLE IF NOT EXISTS profile_media_ops (
  uid TEXT NOT NULL REFERENCES creators(uid) ON DELETE CASCADE,
  slot TEXT NOT NULL CHECK(slot IN ('avatar','cover')),
  token TEXT NOT NULL,
  expires INTEGER NOT NULL,
  previous TEXT NOT NULL,
  previous_box TEXT NOT NULL,
  next TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('uploading','removing','committed')),
  PRIMARY KEY(uid,slot)
);
-- Record the replacement and release the journal in one D1 statement.
CREATE TRIGGER IF NOT EXISTS profile_media_commit
AFTER UPDATE OF state ON profile_media_ops WHEN NEW.state='committed'
BEGIN
  DELETE FROM profile_images WHERE uid=NEW.uid AND slot=NEW.slot AND NEW.next='';
  INSERT INTO profile_images(uid,slot,url,delete_box)
  SELECT NEW.uid,NEW.slot,NEW.next,'' WHERE NEW.next<>''
  ON CONFLICT(uid,slot) DO UPDATE SET url=excluded.url,delete_box='';
  -- Legacy cleanup triggers may enqueue the old image even though the
  -- foreground operation has already confirmed removal at its host.
  DELETE FROM profile_removals WHERE box=NEW.previous_box AND NEW.previous_box<>'';
  DELETE FROM profile_media_ops WHERE uid=NEW.uid AND slot=NEW.slot;
END;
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
