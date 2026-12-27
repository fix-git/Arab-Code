CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY NOT NULL,
  provider TEXT NOT NULL CHECK(provider IN ('email','google','github')),
  provider_hint TEXT CHECK(provider_hint IN ('discord','vanitasx','vercel')),
  subject_key TEXT NOT NULL UNIQUE,
  username_key TEXT UNIQUE,
  profile_box TEXT NOT NULL,
  password_hash TEXT,
  account_email_key TEXT,
  email_verified INTEGER NOT NULL CHECK(email_verified IN (0,1)),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  CHECK ((provider = 'email' AND password_hash IS NOT NULL AND username_key IS NOT NULL)
      OR (provider <> 'email' AND password_hash IS NULL AND username_key IS NULL))
);
CREATE INDEX IF NOT EXISTS users_created_at ON users(created_at);
CREATE INDEX IF NOT EXISTS users_oauth_email_key ON users(account_email_key) WHERE provider IN ('google','github');
CREATE INDEX IF NOT EXISTS users_pending_oauth_email_key ON users(id) WHERE provider IN ('google','github') AND account_email_key IS NULL;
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
CREATE INDEX IF NOT EXISTS sessions_user_expiry ON sessions(user_id,expires_at);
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
  live INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL DEFAULT 0,
  pinned INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS works_live ON works(live,pinned DESC,updated DESC);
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
CREATE INDEX IF NOT EXISTS work_reviews_state ON work_reviews(state);
CREATE TABLE IF NOT EXISTS comment_reviews(id TEXT PRIMARY KEY, uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, item TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE, parent TEXT NOT NULL, message TEXT NOT NULL, created INTEGER NOT NULL, state TEXT NOT NULL CHECK(state IN ('pending','approved')));
CREATE INDEX IF NOT EXISTS comment_reviews_state_created ON comment_reviews(state,created);
CREATE TABLE IF NOT EXISTS safety_reports(id TEXT PRIMARY KEY, item TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE, comment TEXT NOT NULL DEFAULT '', reason TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('open','closed')), created INTEGER NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS safety_report_open ON safety_reports(item,comment) WHERE state='open';
CREATE INDEX IF NOT EXISTS safety_reports_state_created ON safety_reports(state,created DESC);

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

-- At most 24 hourly slots per signal. Rows contain counts and time only.
CREATE TABLE IF NOT EXISTS platform_health_hourly (
  signal TEXT NOT NULL CHECK (signal IN ('activation_email', 'profile_media')),
  slot INTEGER NOT NULL CHECK (slot BETWEEN 0 AND 23),
  hour INTEGER NOT NULL CHECK (hour >= 0),
  attempts INTEGER NOT NULL CHECK (attempts BETWEEN 1 AND 1000000),
  failures INTEGER NOT NULL CHECK (failures BETWEEN 0 AND attempts),
  last_at INTEGER NOT NULL,
  last_failure_at INTEGER,
  PRIMARY KEY(signal, slot)
);

CREATE TABLE IF NOT EXISTS featured_works(
 item TEXT PRIMARY KEY REFERENCES works(id) ON DELETE CASCADE,
 rank INTEGER NOT NULL CHECK(rank BETWEEN 1 AND 20),
 expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS featured_rank ON featured_works(rank,expires_at);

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

CREATE TABLE IF NOT EXISTS password_resets (
  uid TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  proof TEXT NOT NULL,
  issued INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  replacement TEXT
);
CREATE INDEX IF NOT EXISTS resets_expiry ON password_resets(expires);
-- Passwordless email sign-in codes: single-use, 10-minute expiry, 5 attempts.
CREATE TABLE IF NOT EXISTS otp_codes (
  uid TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  proof TEXT NOT NULL,
  issued INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  consumed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS otp_expiry ON otp_codes(expires);
-- Pending signup OTPs keyed by the email subject index (no account yet):
-- single-use, 10-minute expiry, 5 attempts, 60s reissue guard.
CREATE TABLE IF NOT EXISTS signup_otps (
  subject TEXT PRIMARY KEY,
  proof TEXT NOT NULL,
  issued INTEGER NOT NULL,
  expires INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  consumed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS signup_otp_expiry ON signup_otps(expires);
-- Password replacement, single-use consumption and session revocation are
-- all part of the same SQLite statement, not separate network calls.
CREATE TRIGGER IF NOT EXISTS reset_password_consume AFTER UPDATE OF replacement ON password_resets
WHEN NEW.replacement IS NOT NULL
BEGIN
  UPDATE users SET password_hash=NEW.replacement WHERE id=NEW.uid AND provider='email' AND email_verified=1;
  DELETE FROM sessions WHERE user_id=NEW.uid;
  DELETE FROM appeal_sessions WHERE uid=NEW.uid;
  DELETE FROM password_resets WHERE uid=NEW.uid;
END;
-- A normal change invalidates any previously requested recovery code.
CREATE TRIGGER IF NOT EXISTS reset_invalidate_on_password_change AFTER UPDATE OF password_hash ON users
WHEN OLD.password_hash IS NOT NEW.password_hash
BEGIN
  DELETE FROM password_resets WHERE uid=NEW.id;
END;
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
CREATE TABLE IF NOT EXISTS oauth_clients (
 id TEXT PRIMARY KEY, owner_uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 name TEXT NOT NULL, redirect_uri TEXT NOT NULL, secret_hash TEXT NOT NULL,
 homepage TEXT NOT NULL DEFAULT '', description TEXT NOT NULL DEFAULT '',
 show_details INTEGER NOT NULL DEFAULT 1 CHECK(show_details IN (0,1)),
 created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS oauth_clients_owner ON oauth_clients(owner_uid);
CREATE TABLE IF NOT EXISTS oauth_grants (
 client_id TEXT NOT NULL REFERENCES oauth_clients(id) ON DELETE CASCADE,
 uid TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, subject TEXT NOT NULL,
 epoch TEXT NOT NULL, active INTEGER NOT NULL CHECK(active IN (0,1)),
 granted_at INTEGER NOT NULL,
 PRIMARY KEY(client_id,uid), UNIQUE(client_id,subject)
);
CREATE INDEX IF NOT EXISTS oauth_grants_uid ON oauth_grants(uid,active);
CREATE TABLE IF NOT EXISTS oauth_codes (
 hash TEXT PRIMARY KEY, client_id TEXT NOT NULL, uid TEXT NOT NULL, epoch TEXT NOT NULL,
 challenge TEXT NOT NULL, expires_at INTEGER NOT NULL,
 scope TEXT NOT NULL DEFAULT 'profile' CHECK(scope IN ('profile','profile user:email','read:user','read:user user:email','user:email')),
 share_picture INTEGER NOT NULL DEFAULT 0 CHECK(share_picture IN (0,1)),
 FOREIGN KEY(client_id,uid) REFERENCES oauth_grants(client_id,uid) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS oauth_codes_expires ON oauth_codes(expires_at);
CREATE TABLE IF NOT EXISTS oauth_tokens (
 hash TEXT PRIMARY KEY, client_id TEXT NOT NULL, uid TEXT NOT NULL, epoch TEXT NOT NULL, expires_at INTEGER NOT NULL,
 scope TEXT NOT NULL DEFAULT 'profile' CHECK(scope IN ('profile','profile user:email','read:user','read:user user:email','user:email')),
 share_picture INTEGER NOT NULL DEFAULT 0 CHECK(share_picture IN (0,1)),
 FOREIGN KEY(client_id,uid) REFERENCES oauth_grants(client_id,uid) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS oauth_tokens_expires ON oauth_tokens(expires_at);

-- Store a private Supabase object ID, not the image or an external URL.
CREATE TABLE IF NOT EXISTS oauth_app_logos (
 client_id TEXT PRIMARY KEY REFERENCES oauth_clients(id) ON DELETE CASCADE,
 image_id TEXT UNIQUE CHECK(image_id IS NULL OR (length(image_id)=32 AND image_id NOT GLOB '*[^A-Za-z0-9_-]*')),
 color TEXT NOT NULL DEFAULT '' CHECK(color='' OR (length(color)=7 AND substr(color,1,1)='#' AND substr(color,2) NOT GLOB '*[^0-9a-f]*'))
);
CREATE TRIGGER IF NOT EXISTS oauth_logo_replaced AFTER UPDATE OF image_id ON oauth_app_logos
 WHEN OLD.image_id IS NOT NULL AND OLD.image_id IS NOT NEW.image_id
 BEGIN
  INSERT OR IGNORE INTO profile_removals(box,due) VALUES('supabase:'||OLD.image_id,0);
 END;
CREATE TRIGGER IF NOT EXISTS oauth_logo_deleted AFTER DELETE ON oauth_app_logos
 WHEN OLD.image_id IS NOT NULL
 BEGIN
  INSERT OR IGNORE INTO profile_removals(box,due) VALUES('supabase:'||OLD.image_id,0);
 END;

CREATE TRIGGER IF NOT EXISTS oauth_callback_changed AFTER UPDATE OF redirect_uri ON oauth_clients
 WHEN OLD.redirect_uri IS NOT NEW.redirect_uri
 BEGIN
  DELETE FROM oauth_codes WHERE client_id=NEW.id;
 END;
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
-- Keep the first public human reply, even if that reply later gets deleted.
-- Remove the small receipt only when the original agent comment is deleted.
CREATE TABLE IF NOT EXISTS agent_comment_replies (
  root TEXT PRIMARY KEY REFERENCES interactions(id) ON DELETE CASCADE,
  first_reply TEXT NOT NULL UNIQUE,
  state INTEGER NOT NULL DEFAULT 0 CHECK (state IN (0,1,2))
);
-- Existing threads with a public human reply are closed, never replayed.
INSERT OR IGNORE INTO agent_comment_replies(root,first_reply,state)
SELECT original.id,min(incoming.id),2 FROM comment_links l
JOIN interactions original ON original.id=l.parent AND original.kind='comment'
JOIN interactions incoming ON incoming.id=l.child AND incoming.kind='comment' AND incoming.target=original.target
WHERE original.uid IN ('agent:glm','agent:laguna','agent:qwen','agent:minimax')
  AND incoming.uid NOT LIKE 'agent:%'
  AND NOT EXISTS (SELECT 1 FROM comment_links ancestor WHERE ancestor.child=original.id)
GROUP BY original.id;
CREATE TRIGGER IF NOT EXISTS agent_comment_first_public_reply AFTER INSERT ON comment_links
BEGIN
  INSERT OR IGNORE INTO agent_comment_replies(root,first_reply)
  SELECT original.id,incoming.id FROM interactions original
  JOIN interactions incoming ON incoming.id=NEW.child AND incoming.target=original.target
  JOIN works w ON w.id=original.target AND w.live=1 AND w.price=0 AND w.kind<>'product'
  WHERE original.id=NEW.parent AND original.kind='comment' AND incoming.kind='comment'
    AND original.uid IN ('agent:glm','agent:laguna','agent:qwen','agent:minimax')
    AND incoming.uid NOT LIKE 'agent:%'
    AND NOT EXISTS (SELECT 1 FROM comment_links ancestor WHERE ancestor.child=original.id);
END;
-- Close the receipt in the same transaction as queuing/publishing the one answer.
CREATE TRIGGER IF NOT EXISTS agent_comment_reply_completed AFTER INSERT ON comment_reviews
WHEN NEW.uid IN ('agent:glm','agent:laguna','agent:qwen','agent:minimax') AND NEW.parent<>''
BEGIN
  UPDATE agent_comment_replies SET state=2 WHERE first_reply=NEW.parent AND state=1
    AND EXISTS(SELECT 1 FROM interactions r WHERE r.id=root AND r.uid=NEW.uid AND r.target=NEW.item);
END;

CREATE TABLE IF NOT EXISTS work_first_publication (
  item TEXT PRIMARY KEY REFERENCES works(id) ON DELETE CASCADE,
  stamp INTEGER NOT NULL
);
CREATE TRIGGER IF NOT EXISTS first_public_insert AFTER INSERT ON works
WHEN NEW.live=1 BEGIN
  INSERT INTO work_first_publication(item,stamp) VALUES(NEW.id,unixepoch()*1000) ON CONFLICT(item) DO NOTHING;
END;
CREATE TRIGGER IF NOT EXISTS first_public_release AFTER UPDATE OF live ON works
WHEN OLD.live=0 AND NEW.live=1 BEGIN
  INSERT INTO work_first_publication(item,stamp) VALUES(NEW.id,unixepoch()*1000) ON CONFLICT(item) DO NOTHING;
END;
INSERT OR IGNORE INTO work_first_publication(item,stamp) SELECT id,updated FROM works WHERE live=1;

CREATE INDEX IF NOT EXISTS work_first_publication_stamp ON work_first_publication(stamp,item);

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
