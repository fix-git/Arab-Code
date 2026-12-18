-- Admin roles and verified-creator badges for an existing D1 database.
-- Apply this BEFORE deploying the updated db/worker.ts (see AUTH.md).
-- Fresh databases get both columns directly from schema.sql instead.
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin'));
ALTER TABLE creators ADD COLUMN verified INTEGER NOT NULL DEFAULT 0 CHECK(verified IN (0,1));

-- Demo developer showcase accounts below are idempotent seeds (see schema.sql).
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
