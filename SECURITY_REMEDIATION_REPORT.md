# تقرير معالجة أمنية — Arab Code (فرع `security/hardening`)

> نطاق التنفيذ: إصلاحات داخل الكود فقط. لم يُنشر شيء إلى Production، ولم تُطبَّق أي هجرة على قواعد بيانات بعيدة (D1/Supabase) — ملفات SQL جاهزة للتطبيق اليدوي الموثّق أدناه. لم تُعرض أي قيم أسرار في هذا التقرير.

## 1. الثغرات المؤكدة قبل الإصلاح (من التقرير السابق، تم التحقق منها في الكود)

| # | المشكلة | الخطورة |
|---|---|---|
| 1 | التحقق من البريد قابل للتعطيل بـ env؛ حساب غير موثّق يحصل على جلسة كاملة (`lib/auth/email.ts`) | High شرطي (إنتاج) |
| 2 | تعداد البريد عند التسجيل (`409 unavailable` مقابل نجاح) | Medium |
| 3 | دلو throttle مشترك `unknown` خارج Vercel/البوابة يقفل على الجميع | Medium |
| 4 | GETs عامة/إدارية بلا throttle (hub comments, follows, featured, thumbnail, admin/*) | Medium |
| 5 | تحليل جسم الطلب قبل المصادقة في chat/hub/settings-security | Medium |
| 6 | إبطال كود الاسترداد كل 60 ثانية عند طلب جديد + لا CAPTCHA | Medium |
| 7 | سياسة كلمة مرور طولية فقط (بلا فحص شائع/مسرّب) | Medium |
| 8 | CSP ضعيفة على الصفحات العامة (`/` و`/privacy`)، لا HSTS | Medium-Low |
| 9 | لا Error Boundaries؛ `JSON` بلا تحقق شكلي يسبب انهيار الصفحة | Medium-Low |
| 10 | Recursive CTE للتعليقات بلا حد عمق (تكلفة O(n²)) | Low-Med |
| 11 | طلبات Worker أحادية بلا إعادة محاولة (أعطال عابرة = فشل دخول/حفظ) | Low |
| 12 | `.gitignore` لا يغطي `.vercel/.wrangler/*.pem/*.key/*.log` | Low |
| 13 | توقيع البوابة غير مربوط بالمسار (replay عبر مسارات خلال 60ث) | Low |
| 14 | `window.location.assign(data.url)` بلا تحقق عميل؛ hydration mismatch في تاريخ AdminAppeals | Low |

## 2. ما تم إصلاحه فعليًا

**المصادقة (P0)**
- التحقق من البريد **إلزامي قسريًا في Vercel Production** ولا يُعطَّل بـ env (`lib/security-config.ts` ← `requiresEmailVerification()`).
- منع الجلسة الكاملة لغير المتحققين مع مسار آمن للحسابات القديمة: إعادة تحقق برمز مختوم مربوط بهاش كلمة المرور الحالي (`verifyEmail` في Worker) يقلب `email_verified=1` للصف الموجود — **لا حذف بيانات**، ومحدود 3/15 دقيقة لكل حساب.
- منع تعداد البريد: بريد مسجل عند إنشاء حساب يعيد نفس شكل النجاح `202 {verifyEmail:true}` دون إرسال بريد للضحية (أسماء المستخدم علنية أصلًا فما زال `username_taken`).
- فحص كلمات مرور شائعة/مسرّبة محليًا بالكامل (`lib/auth/password-policy.ts`: قائمة denylist + أنماط تكرار/تسلسل + رفض احتواء local-part البريد) — بلا أي إرسال خارجي. مطبّق في التسجيل والاسترداد وتغيير كلمة المرور.
- CAPTCHA (Cloudflare Turnstile): تحقق خادمي fail-closed عند ضبط `TURNSTILE_SECRET_KEY`، وويدجت عميل عند `NEXT_PUBLIC_TURNSTILE_SITE_KEY` في نموذجي التسجيل والاسترداد (+ CSP).
- إغراق الاسترداد: نافذة استبدال الكود من 60ث إلى **300ث** في Worker (`db/worker.ts`) وواجهة العميل.
- الجلسات: التدوير وإلغاء الكل عند تغيير كلمة المرور/الاسترداد كان موجودًا أصلًا وتم التحقق منه (`changePassword`/`resetConsume` في Worker) — بلا تغيير سلوكي.

**Rate Limiting (P0)** — أُعيد بناء `throttle()`:
- حُذف دلو `unknown` المشترك: حدود الحساب/الجلسة لا تعتمد على IP إطلاقًا؛ حد IP يُطبَّق فقط عند وجود IP موثوق (بوابة موقعة أو `x-vercel-forwarded-for` على Vercel فقط)، وبدونه fail-open لذلك الدلو وحده مع **تسجيل أمني** `rate_limit_unavailable` بدل قفل جماعي.
- كل `429` يحمل الآن `Retry-After: 900` تلقائيًا من `json()`.
- حدود جديدة: `comments-read` و`follows-read` و`featured-read` (120)، `thumbnail-read` (60)، وبوابة إدارية موحدة `adminGate` (120 حسابيًا) قبل أي استدعاء Worker في كل مسارات `admin/*` (ما عدا mail التي لها حدودها الخاصة المشدّدة أصلًا).

**API/داخلي (P1)**
- المصادقة قبل تحليل الجسم: `chat`، `hub POST`، `settings/security POST`.
- `featured` عام: كاش مشترك قصير (`public, max-age=30, s-maxage=30, SWR=60`) — البيانات الخاصة تبقى `private, no-store` كما هي.
- توقيع البوابة أصبح مربوطًا بالمسار (`edge/gateway.ts` + `lib/gateway.ts`) مع قبول التوافق القديم خلال نافذة 60ث للنشر المتدرج.
- `store()`: إعادة محاولة مع backoff+jitter **للقراءات الآمنة فقط** (قائمة بيضاء) + circuit breaker خفيف للنسخ الدافئة.
- فصل/تدوير مفاتيح: `ARAB_AUTH_KEY_PREVIOUS` — `open()` و`verifyPassword()` يقبلان المفتاح السابق أثناء نافذة التدوير، والختم/الهاش الجديدان دائمًا بالمفتاح الحالي.

**HTTP/متصفح (P1)**
- CSP الصارمة بـ nonce على **كل** الصفحات بما فيها العامة، وحقول Turnstile تُضاف فقط عند ضبط مفتاح الموقع.
- `Strict-Transport-Security` (proxy عند HTTPS/إنتاج + `next.config.ts`).

**Frontend (P2)**
- `app/[lang]/error.tsx` + `app/global-error.tsx` (حدود خطأ ثنائية اللغة مع إعادة محاولة).
- تحقق شكلي من الاستجابات في `ProfileConnections` و`AdminModeration`.
- تحقق من وجهة OAuth قبل `location.assign` (hosts مسموحة فقط).
- إصلاح hydration بـ `suppressHydrationWarning` على تاريخ الاعتراضات.

**أسرار/مراقبة (P1/P2)**
- `.gitignore`: `.vercel/ .wrangler/ *.pem/*.key/*.p12/*.pfx/*.log .dev.vars*` (+ استثناء `.env.example`).
- سجل أمني منظم `lib/security-log.ts` (أحداث: `login_failed`, `rate_limited`, `rate_limit_unavailable`, `db_unavailable`, `db_circuit_open`) — يرفض حقولًا بأسماء مريبة (`password|secret|token|code|proof|hash|signature`) دفاعيًا.
- هجرات SQL جاهزة: `db/security-hardening.sql` (فهرس `admin_audit_created` — تبيّن أن باقي الفهارس المقترحة موجودة أصلًا كـ PK/UNIQUE)، و`db/supabase-storage-rls.sql` (bucket خاص + إزالة سياسات متساهلة؛ service_role يتجاوز RLS).

## 3. مشكلات غير مؤكدة أو مصنّفة بشكل خاطئ في التقرير السابق

- **«Worker إداري يُستدعى قبل التحقق» (M3 سابقًا): مبالغ فيه.** `adminContext()` محلي بلا DB؛ الطلبات المجهولة (بلا كوكيز جلسة صالحة الشكل) كانت تُرفض قبل أي `store()`. الإصلاح الحقيقي المطبق هو throttle حسابي يمنع الجلسات الصالحة من إغراق Worker.
- **تعداد عبر التوقيت في الدخول:** غير موجود أصلًا (تحقق ثابت التكلفة + `timingSafeEqual`) — تأكد بالقراءة.
- **اقتراح فهارس `creators.handle`/`comment_links.child`/`follows(uid,target)`:** موجودة فعليًا (UNIQUE/PK) في `db/schema.sql` — لم تُضف مكررات؛ أضيف فهرس `admin_audit` الناقص فقط. بحث `instr()` بـ contains لا يمكن تسريعه بفهرس B-tree، وFTS الكامل متروك كمتابعة مقاسة (أسماء العرض تعيش جزئيًا في صناديق مختومة لا تُفهرس).
- **لا Critical ولا High مباشر في الكود** — تأكد مجددًا: لا IDOR/SSRF/SQLi/XSS/path-traversal مؤكدة، والصلاحيات تُعاد داخل SQL.

## 4. الملفات المعدّلة وأسبابها

جديدة: `lib/security-log.ts`، `lib/security-config.ts`، `lib/auth/password-policy.ts`، `lib/auth/captcha.ts`، `app/login/Turnstile.tsx`، `app/[lang]/error.tsx`، `app/global-error.tsx`، `db/security-hardening.sql`، `db/supabase-storage-rls.sql`، `tests/security-hardening.mts`، هذا التقرير.
معدّلة: `lib/auth/{crypto,session,store,email,email-verification,password-reset,admin}.ts`، `db/worker.ts` (lookup موسّع، `verifyEmail`، عمق CTE ≤30، استبدال كود 300ث)، `proxy.ts`، `next.config.ts`، `lib/gateway.ts`، `edge/gateway.ts`، `app/api/chat/route.ts`، `app/api/hub/route.ts`، `app/api/hub/follows/route.ts`، `app/api/featured/route.ts`، `app/project-thumbnail/route.ts`، `app/api/settings/security/route.ts`، كل `app/api/admin/*/route.ts` (بوابة throttle)، `app/login/{LoginForm,ResetPasswordForm}.tsx`، `app/hub/{ProfileConnections,AdminModeration,AdminAppeals}.tsx`، `.gitignore`، `AUTH.md`.

## 5. نتائج الاختبارات الفعلية (محلية، على هذا الجهاز)

| الاختبار | النتيجة |
|---|---|
| `node tests/security-hardening.mts` (جديد: سياسة كلمات، فرض الإنتاج، تنقية السجل) | **PASS** |
| `npx tsc --noEmit` | **PASS** (exit 0) |
| `npm run build` | **PASS** |
| `node tests/run.mts` (مجموعة auth الكاملة) | **PASS** |
| `node tests/run.mts --verify-email` | **PASS** |
| `tests/password-reset.mts` (بخادم fixtures + `ARAB_TEST_PASSWORD_RESET=1`) | **PASS** |
| `tests/security-settings.mts` | **PASS** |
| `tests/follow-lists.mts` | **PASS** |
| `tests/member-settings.mts` | **PASS** |
| `tests/moderation-access.mts` (بـ `ARAB_ADMIN_OWNER_EMAIL=qa@example.invalid`) | **PASS** |
| `tests/appeals.mts` (بنفس متغير المالك) | **PASS** |
| ESLint | **لم يُشغَّل**: المستودع بلا أي إعداد ESLint أو تبعية له (Next 16 أزال `next lint`) — لم أضف أداة جديدة خارج النطاق |
| اختبارات ضغط/أداء | **لم تُنفَّذ** بلا بيئة staging مصرح بها؛ انظر القسم 7 |

ملاحظة تشغيلية: فشلان أوليان في `moderation-access`/`appeals` كانا بسبب غياب `ARAB_ADMIN_OWNER_EMAIL` في بيئة الخادم التجريبي (موثّق في ترويسة الاختبار نفسه)، وبغيابه فشل الاسترداد أول مرة أيضًا بسبب غياب `ARAB_TEST_PASSWORD_RESET=1` — بعد ضبط البيئتين نجحت المجموعات كلها. هذه ليست انحدارات بالكود.

## 6. فحص التبعيات والأسرار

- `npm audit --registry https://registry.npmjs.org` → **0 vulnerabilities** (السجل المحلي المعكوس `npmmirror` يعيد 404 على audit endpoint — قيد بيئة لا كود).
- فحص أنماط أسرار (مفاتيح خاصة، `sk-`، `AKIA`، `ghp_`، رموز Slack) في المستودع: **لا نتائج**. لا قيم `test-only` في `app/` أو `lib/` (توجد فقط في `tests/fixtures.mts`). تاريخ Git: هذا المستودع أُنشئ حديثًا لهذه المهمة (لم يكن repo أصلًا) فلا يوجد تاريخ سابق لفحصه — يُنصح بفحص المستودع الأصلي خارج هذه النسخة.

## 7. مقارنة الأداء قبل/بعد

لم تُجرَ قياسات أداء مضبوطة قبل/بعد (لا baseline ملتقط أصلًا)، فلا أرقام مختلقة. التغييرات المحدودة التكلفة: عمق CTE للتعليقات صار ≤30 (يقلل أسوأ حالة)، كاش featured يقلل طلبات D1، throttle الإدارة يوقف طلبات Worker للمجهولين أصلًا (كانت قصيرة الدائرة)، وإعادة المحاولة مقصورة على القراءات الآمنة. التكلفة المضافة الوحيدة الملحوظة: فحص كلمة المرور الشائعة O(1)-ish محليًا قبل الهاش.

## 8. المخاطر المتبقية

- **Turnstile اختياري حتى يُضبط في الإنتاج** (المفتاحان معًا) — بدونه تبقى الحماية على حدود IP/الحساب الحالية.
- مفتاح `ARAB_AUTH_KEY` الحالي يدير فهارس الهوية المخزنة (`index()`): تدويره يحتاج هجرة reindex منفصلة؛ `ARAB_AUTH_KEY_PREVIOUS` يغطي الختوم وكلمات المرور فقط.
- نافذتا replay للبوابة (60ث) ولأوامر Worker (30ث) بلا nonce مخزن — التخفيف الحالي: ربط بالمسار + idempotency العمليات.
- جلسة 7 أيام بلا idle-timeout (يحتاج تعديل schema/Worker أعمق)؛ التدوير عند الدخول وتغيير كلمة المرور والاسترداد موجود.
- اشتباه: منح المشرفين شارات `pro` (`db/worker.ts:619`) لم يُغيَّر — يحتاج تأكيد نية صاحب المشروع.
- تاريخ محادثة chat في `sessionStorage` (بلا توكنات؛ يُمسح عند الخروج) — خطر متبقٍ منخفض مقبول.
- ملحوظة Turnstile: ضبط السرّ دون مفتاح الموقع (أو العكس) يجعل النماذج تفشل مغلقة — اضبطهما معًا وأعد بناء العميل.
- هجرة `db/security-hardening.sql` وسياسات Supabase تحتاج تطبيقًا يدويًا على البيئات البعيدة قبل النشر.

## 9. إعدادات الإنتاج المطلوبة

- `ARAB_EMAIL_VERIFY=1` + `ARAB_RESEND_API_KEY` (إلزامي فعليًا في Vercel Production — بلا Resend يفشل التسجيل مغلقًا بدل تجاوز التحقق).
- `TURNSTILE_SECRET_KEY` + `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (معًا، وإعادة بناء للعميل عند تغيير الثاني).
- تطبيق `db/security-hardening.sql` على D1 و`db/supabase-storage-rls.sql` في Supabase SQL Editor، والتحقق أن bucket `profile-media` خاص.
- `ARAB_AUTH_KEY_PREVIOUS` فقط أثناء نوافذ التدوير.
- إعادة نشر `edge/gateway.ts` (توقيع مربوط بالمسار) — القديم ما زال مقبولًا مؤقتًا من جهة الأصل.

## 10. خطوات النشر والتراجع

1. تطبيق هجرة D1 (فهرس واحد، تراجعه `DROP INDEX`) وهجرة Supabase (تراجعها إعادة سياسات لوحة التحكم).
2. نشر الـ Worker (`db/worker.ts`) ثم تطبيق Vercel من فرع `security/hardening` بعد مراجعة بشرية — **لم يُنشر شيء في هذه المهمة**.
3. ضبط متغيرات القسم 9 وإعادة النشر؛ التحقق من إرسال بريد التفعيل ومن ويدجت Turnstile.
4. التراجع: إعادة نشر إصدار ما قبل الدمج (التغييرات متوافقة خلفيًا مع البيانات؛ الحقول المضافة في `lookup` إضافية فقط، و`verifyEmail` عملية إضافية لا تغير مخططًا).

## 11. التقييم الأمني النهائي

المنصة كانت مُحصّنة أصلًا في الجوهر (تشفير/جلسات/OAuth/صلاحيات داخل SQL/عزل معاينة)، والعمل هنا أغلق الفجوات التشغيلية حوله: فرض التحقق في الإنتاج قسريًا، throttle بلا دلو مشترك ومعه `Retry-After`، حماية استرداد وتسجيل من التعداد والإغراق، ترويسات موحدة، ومتانة فرونت إند/اتصال. لم تظهر أي Critical/High مباشرة في الكود أثناء المراجعة أو الإصلاح، ونجحت كل مجموعات الاختبارات المشغّلة محليًا. التقييم: **مقبولة للنشر المشروط** بضبط إعدادات القسم 9 وتطبيق هجرتي القاعدة — مع بقاء البنود في القسم 8 كخطة متابعة.
