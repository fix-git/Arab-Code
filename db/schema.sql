CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY NOT NULL,
  provider TEXT NOT NULL CHECK(provider IN ('email','google','github')),
  subject_key TEXT NOT NULL UNIQUE,
  username_key TEXT UNIQUE,
  profile_box TEXT NOT NULL,
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin')),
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
  profile_links TEXT NOT NULL DEFAULT '{"sites":[],"social":[]}', bio TEXT NOT NULL DEFAULT '', seen INTEGER NOT NULL DEFAULT 0,
  verified INTEGER NOT NULL DEFAULT 0 CHECK(verified IN (0,1))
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

-- Prospective/demo developer accounts showcased in the directory. They can
-- never sign in (no usable password or sealed profile) and their bios say
-- they are demo accounts. Two are pre-verified; two await admin review and
-- surface in the console's prospective-developers list.
INSERT OR IGNORE INTO users(id,provider,subject_key,username_key,profile_box,password_hash,role,email_verified) VALUES
 ('demo:nour','email','demo:nour:subject','demo:nour:username','','disabled','user',0),
 ('demo:omar','email','demo:omar:subject','demo:omar:username','','disabled','user',0),
 ('demo:sara','email','demo:sara:subject','demo:sara:username','','disabled','user',0),
 ('demo:youssef','email','demo:youssef:subject','demo:youssef:username','','disabled','user',0);
INSERT OR IGNORE INTO creators(uid,handle,display_name,bio,verified) VALUES
 ('demo:nour','nour-dev','نور الدين','مطور واجهات أمامية — حساب تجريبي للعرض على المنصة',1),
 ('demo:omar','omar-khaled','عمر خالد','مطور خادم وقواعد بيانات — حساب تجريبي للعرض على المنصة',1),
 ('demo:sara','sara-mahmoud','سارة محمود','مطورة متكاملة — حساب تجريبي للعرض على المنصة',0),
 ('demo:youssef','youssef-dev','يوسف سامي','مهتم بأدوات المطورين والذكاء الاصطناعي — حساب تجريبي للعرض على المنصة',0);
INSERT OR IGNORE INTO works(id,uid,kind,title,summary,tech,source,price,live,updated) VALUES
 ('nour-datefmt','demo:nour','snippet','منسّق تواريخ عربي','تنسيق التواريخ بالعربية مع Intl.DateTimeFormat وخيارات مرنة.','JavaScript','[{"name":"date.js","code":"function arabicDate(date, locale = \"ar-EG\") {\n  return new Intl.DateTimeFormat(locale, { weekday: \"long\", day: \"numeric\", month: \"long\", year: \"numeric\" }).format(date);\n}\nconsole.log(arabicDate(new Date()));"}]',0,1,unixepoch()-86400),
 ('omar-health','demo:omar','project','فحص صحة خادم','خادم Node.js صغير بلا تبعيات مع نقطة فحص صحة جاهزة للنشر.','Node.js','[{"name":"server.js","code":"const http = require(\"node:http\");\nconst server = http.createServer((req, res) => {\n  if (req.url === \"/health\") { res.writeHead(200, { \"content-type\": \"application/json\" }); return res.end(JSON.stringify({ ok: true })); }\n  res.writeHead(404); res.end(\"not found\");\n});\nserver.listen(process.env.PORT || 3000);"}]',0,1,unixepoch()-172800),
 ('sara-card','demo:sara','component','بطاقة منتج متجاوبة','مكوّن بطاقة منتج بتصميم متجاوب وحالة فراغ واضحة.','React · CSS','[{"name":"ProductCard.tsx","code":"export function ProductCard({ name, price }: { name: string; price: number }) {\n  return <article><h3>{name}</h3><p>{price} ج.م</p></article>;\n}"}]',0,1,unixepoch()-43200),
 ('youssef-slug','demo:youssef','snippet','مولّد روابط نظيفة','تحويل العناوين متعددة الكلمات إلى روابط نظيفة بشرطات.','JavaScript','[{"name":"slug.js","code":"function slug(text) {\n  return text.toLowerCase().trim().split(\" \").join(\"-\");\n}\nconsole.log(slug(\"مرحبا بالعالم\"));"}]',0,1,unixepoch()-3600);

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
AFTER DELETE ON profile_images 
BEGIN
  INSERT OR IGNORE INTO profile_removals(box) VALUES(OLD.delete_box);
END;
CREATE TRIGGER IF NOT EXISTS profile_after_update
AFTER UPDATE ON profile_images WHEN OLD.url <> NEW.url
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
