# تسجيل الدخول بعرب كود — OAuth Apps

هذه الميزة مستقلة عن استخدام Google وGitHub لتسجيل الدخول إلى عرب كود.
الإطلاق مغلق افتراضيًا. فعّل `ARAB_OAUTH_PROVIDER=1` فقط بعد تطبيق
`db/oauth-provider.sql` على D1 ونشر Worker المتوافق والتحقق من الاختبار المعزول.

1. سجّل تطبيقًا من **الإعدادات ← للمطورين ← تطبيقات OAuth** بحساب بريد موثّق.
2. استخدم عنوان استدعاء HTTPS مطابقًا حرفيًا لما سجّلته، واحفظ السر في الخادم.
3. وجّه المستخدم إلى `/ar/oauth/authorize` (أو `/en/oauth/authorize`)
   مع `response_type=code`، و`client_id` و`redirect_uri` المسجّلين، و`scope=profile`،
   و`state` عشوائي مربوط بجلسة العميل، و`code_challenge` و`code_challenge_method=S256`.
4. عند العودة، تحقّق من `state` ثم استبدل الكود عبر
   `POST /api/oauth/token` بصيغة form-urlencoded. استخدم سر العميل عبر HTTP Basic
   أو الحقلين `client_id` و`client_secret`، وأرسل `grant_type=authorization_code`
   و`code` و`code_verifier` وعنوان الرجوع نفسه.
5. اطلب `GET /api/oauth/userinfo` باستخدام `Authorization: Bearer …`.
   اربط الحساب بـ`id`، وهو معرّف ثابت لهذا التطبيق فقط، لا باسم المستخدم.
   `name` و`username` هما بيانات العرض العام وقد يكونان فارغين.

دعم تطبيقات الويب التي تملك خادمًا فقط. ليس هذا موفّر OpenID Connect؛ لا يوجد
ID token أو refresh token أو صلاحية للوصول للبريد أو النشر. كود التفويض ينتهي
بعد ثلاث دقائق ويُستخدم مرة واحدة. رمز الوصول صالح ١٥ دقيقة. إلغاء الموافقة
من الإعدادات يبطل الأكواد والرموز السابقة، وحذف التطبيق يبطل الوصول لكل مستخدميه.
سر العميل يظهر مرة واحدة عند الإنشاء.

### Application logo

After registration, open **Edit → General → Upload logo** in Settings → OAuth apps. PNG, JPEG, WebP and GIF uploads up to 1 MB are converted to a square static WebP image. The logo appears on the authorization screen and can be replaced or removed without changing credentials or grants. The image is publicly visible through Arab Code, not stored in D1. Upgrading an existing database requires applying `db/oauth-app-logos.sql` before deploying the Worker and frontend.

The management routes are /settings/oauth-apps, /settings/oauth-apps/new, and /settings/oauth-apps/:id under /ar or /en. Apply `db/oauth-app-details.sql` before releasing those pages; legacy apps retain their credentials and logo. Changing a callback invalidates pending authorization codes.

A verified account can register up to three apps; reducing the limit does not remove existing apps. Logo uploads use a square crop preview and a customizable circular badge. Apply `db/oauth-logo-color.sql` before deploying the badge controls.
