import { oauthServerExample } from "./help-oauth-code";
import { additionalGuides } from "./help-more";
import { supportAddress } from "./support-mail";

export type HelpLang = "ar" | "en";
type Local = Record<HelpLang, string>;
type Destination = "login" | "settings" | "settings/oauth-apps" | "help/articles/oauth-apps" | "help/articles/oauth-backend" | "edit-profile" | "workspace" | "explore" | "saved" | "notifications" | "appeals" | "ai";
type Section = { code?: { language: "js"|"sh"; source: string }; id: string; title: Local; body: Local; signIn?: Local; link?: { to: Destination; label: Local } };
export type Guide = { slug: string; group: GroupId; title: Local; summary: Local; terms: string; sections: Section[] };
type GroupId = "account" | "works" | "profiles" | "safety" | "community" | "support";
const l = (ar: string, en: string): Local => ({ar,en});
export const helpGroups = [
  { id: "account", title: l("الحساب وتسجيل الدخول","Accounts and sign-in"), summary: l("التفعيل، كلمة المرور، والوصول لحسابك.","Activation, passwords, and accessing your account.") },
  { id: "works", title: l("النشر والمشاريع","Publishing and projects"), summary: l("من أول مسودة لحد ما الناس تشوف شغلك.","From your first draft to sharing your work.") },
  { id: "profiles", title: l("الملف الشخصي والخصوصية","Profiles and privacy"), summary: l("الصور والروابط والتوثيق وقوائم المتابعة.","Photos, links, badges, and following lists.") },
  { id: "safety", title: l("الأمان وقرارات الإشراف","Safety and moderation"), summary: l("التحذيرات، الاستئناف، والإبلاغ عن مشكلة.","Warnings, appeals, and reporting a problem.") },
  { id: "community", title: l("المجتمع والمساعد الذكي","Community and AI"), summary: l("اكتشف أعمالًا، احفظها، واضبط التفاعل معها.","Find and save work, and manage interactions.") },
  { id: "support", title: l("التواصل مع الدعم","Contact support"), summary: l("إزاي توصف مشكلة لفريق عرب كود.","How to describe a problem to the Arab Code team.") },
] as const;
export const helpGuides: Guide[] = [
  { slug:"activate-account", group:"account", title:l("تفعيل حسابك بالبريد الإلكتروني","Activate your account by email"),
    summary:l("استخدم رابط التفعيل وكلمة المرور اللي سجلت بيها، واعرف تعمل إيه لو الرسالة ماوصلتش.","Use your activation link and original password, and find out what to do if the email doesn’t arrive."),
    terms:"تسجيل حساب جديد حساب قديم تفعيل حساب موجود تفعيل البريد تأكيد ايميل signup register verify verification existing account legacy reverify",
    sections:[
      {id:"open-link",title:l("افتح رابط التفعيل","Open the activation link"),body:l("لو سجلت ببريد إلكتروني وكلمة مرور، افتح رسالة التفعيل واضغط على الرابط خلال ٣٠ دقيقة. اكتب نفس كلمة المرور اللي استخدمتها في التسجيل، وبعدها تقدر تدخل بحسابك.","If you signed up with email and a password, open the activation email and follow the link within 30 minutes. Enter the password you originally chose to finish setting up your account.")},
      {id:"existing-account",title:l("تفعيل بريد حساب موجود","Verify the email on an existing account"),
        body:l("لو عندك حساب قديم ببريد وكلمة مرور وبريدك لسه مش مفعّل، سجّل الدخول بنفس البريد وكلمة مرورك الحالية. افتح رسالة التفعيل اللي جاية من accounts@mail.arabcode.bmg-inc.web.id، واكتب كلمة مرورك على صفحة عرب كود نفسها فقط. لو الرابط انتهى، سجّل الدخول بنفس الطريقة عشان تطلب رابط جديد؛ مش محتاج تفتح حساب جديد أو تختار الدخول بجوجل. تفعيل البريد مش هو شارة التوثيق جنب الاسم.",
          "If you already have an email-and-password account with an unverified email, sign in with the same email and your current password. Open the activation email from accounts@mail.arabcode.bmg-inc.web.id and enter your password only on the Arab Code page. If the link expires, sign in the same way to request a new one. Don’t create a new account or switch to Google sign-in. Email verification is separate from the public profile badge."),
        signIn:l("افتح صفحة تسجيل الدخول","Open the sign-in page")},
      {id:"no-email",title:l("لو الرسالة ماوصلتش أو الرابط انتهى","If the email is missing or the link expired"),
        body:l("راجع كتابة البريد ومجلد الرسائل غير المرغوب فيها. لو كنت بتسجّل حساب جديد لأول مرة ولسه ما اتفعّلش، ممكن تبدأ التسجيل من جديد لطلب رابط حديث. أما لو الحساب موجود أصلًا، اطلب الرابط من تسجيل الدخول. لو المشكلة مستمرة، راسل الدعم من غير ما تشارك كلمة المرور أو رابط التفعيل.",
          "Check the email spelling and your spam folder. If you were creating a brand-new account and never activated it, start signup again for a new link. If your account already exists, request the link by signing in instead. If you’re still stuck, email support without including your password or activation link.")},
    ]},
  { slug:"reset-password", group:"account", title:l("استعادة كلمة المرور","Reset your password"),
    summary:l("استرجع حساب البريد بكود من ٨ أرقام، أو ارجع لمزوّد تسجيل الدخول.","Recover an email account with an eight-digit code, or use your sign-in provider."),
    terms:"نسيت باسورد الباسورد كود رمز reset forgot password recovery",
    sections:[
      {id:"request-code", title:l("اطلب كود الاستعادة","Request a reset code"),body:l("من صفحة الدخول، افتح «نسيت كلمة المرور؟» واكتب بريد حسابك المفعّل. لو الحساب مسجّل ببريد وكلمة مرور، هيوصلك كود من ٨ أرقام صالح لمدة ١٠ دقايق. بعد تعيين كلمة مرور جديدة، سجّل دخولك من تاني على أجهزتك.","Choose “Forgot password?” on the sign-in page and enter your verified email. If you signed up with email and a password, you’ll get an eight-digit code valid for 10 minutes. After changing your password, sign in again on your devices.")},
      {id:"provider",title:l("لو كنت بتدخل بجوجل أو GitHub","If you sign in with Google or GitHub"),body:l("استعادة الوصول لحساب جوجل أو GitHub بتتم عند المزوّد نفسه، مش بكود من عرب كود. ما تشاركش كود الاستعادة مع أي حد.","Recover your Google or GitHub account through that provider, not through an Arab Code code. Never share a reset code.")},
    ]},
  { slug:"publish-work", group:"works", title:l("انشر أول عمل على عرب كود","Publish your first work on Arab Code"),
    summary:l("اختار نوع العمل، جهّز بياناته ومعاينته، وبعدها انشره.","Choose the work type, prepare its details and preview, then publish."),
    terms:"بوست انشاء مقتطف مكون مشروع منتج صفحة html css snippet component create drafts",
    sections:[
      {id:"choose-type",title:l("اختار النوع المناسب","Choose the right type"),body:l("من «إنشاء»، اختار مشروع للملفات المتعددة، صفحة ويب لعمل HTML، مقتطف لجزء صغير من الكود، أو مكوّن قابل لإعادة الاستخدام. استخدم «منشور» لو هتشارك شرح أو تحديث نصي، و«منتج» لو هتعرض منتج.","From Create, choose a project for multiple files, a web page for HTML, a snippet for a small piece of code, or a component for reusable UI. Use Post for a written update or Product for a product listing.")},
      {id:"before-publish",title:l("راجع شغلك قبل النشر","Review before publishing"),body:l("ضيف عنوان ووصف واضحين، واحفظه كمسودة لو لسه بتشتغل عليه. لو النوع بيدعم المعاينة، شغّلها وراجع النتيجة. قبل النشر، شيل أي مفاتيح خاصة أو بيانات مش عايزها تظهر للناس.","Add a clear title and description, and save a draft if it isn’t ready. If the work supports a preview, run it and check the result. Remove private keys and any information you don’t want to share before publishing.")},
    ]},
  { slug:"work-preview", group:"works", title:l("ليه بعض الأعمال ملهاش معاينة؟","Why don’t some works have a preview?"),
    summary:l("فرق بين الغلاف ومعاينة التشغيل، واعرف إمتى الكود يتشغّل.","Tell the difference between a cover and a runnable preview."),
    terms:"تشغيل غلاف جافاسكربت عرض preview run thumbnail javascript",
    sections:[
      {id:"preview-or-cover",title:l("المعاينة والغلاف مش نفس الحاجة","A cover is not a running preview"),body:l("المعاينة بتعرض شكل العمل لو نوعه يدعم العرض داخل المتصفح. بعض المقتطفات وأنواع الكود ما لهاش معاينة تشغيل في استكشف، فهتشوف غلاف بدلها. الغلاف لوحده مش معناه إن الكود اشتغل.","A preview shows how a work looks when its type supports display in the browser. Some snippets and code types don’t show a running preview in Explore and get a cover instead. A cover alone doesn’t mean the code ran.")},
      {id:"find-preview",title:l("فين تلاقي التشغيل؟","Where to find the preview"),body:l("افتح صفحة العمل. لو زر «تشغيل» متاح، اضغط عليه لمعاينة النتيجة. لو مش موجود، تقدر تقرأ الكود أو الوصف بدل المعاينة.","Open the work page. If there’s a Run button, use it to preview the result. Otherwise, you can read the code or description.")},
    ]},
  { slug:"profile-photo", group:"profiles", title:l("تغيير صورة الحساب أو الغلاف","Change your profile photo or cover"),
    summary:l("عدّل صورتك من الملف الشخصي، واعرف تعمل إيه لو الرفع ماكملش.","Update your photo from your profile and know what to do if the upload fails."),
    terms:"صوره بروفايل افاتار رفع صورة شخصية غلاف cover avatar upload profile",
    sections:[
      {id:"edit-profile",title:l("عدّل الصور من ملفك الشخصي","Edit images from your profile"),body:l("افتح «ملفي» وبعدها «تعديل الملف الشخصي». اختار صورة حساب أو غلاف جديد، واستنى لحد ما التغيير يكمل. الصورة والغلاف إعدادين منفصلين.","Open My Profile, then Edit profile. Choose a new photo or cover and wait for the change to finish. Your photo and cover are separate settings.")},
      {id:"upload-issue",title:l("لو الصورة ما ظهرتش","If the image doesn’t appear"),body:l("افتح ملفك تاني وشوف هل الصورة الجديدة ظهرت. لو الرفع ظهر له خطأ، جرّب صورة أصغر أو ابعت للدعم وصف الخطوة ونص رسالة الخطأ.","Open your profile again and check whether the new image appears. If the upload shows an error, try a smaller image or contact support with the step and the error text.")},
    ]},
  { slug:"contact-support", group:"support", title:l("التواصل مع فريق دعم عرب كود","Contact Arab Code support"),
    summary:l("اختار بين بريد الدعم وديسكورد وتيليجرام وواتساب، واعرف إيه البيانات اللي ما تبعتهاش.","Choose email, Discord, Telegram, or WhatsApp, and learn what not to share."),
    terms:"تواصل خدمة مساعدة مشكلة بلاغ بريد ايميل دعم ديسكورد تيليجرام تليجرام واتساب support contact help bug Discord Telegram WhatsApp " + supportAddress,
    sections:[
      {id:"community-support",title:l("اختار قناة الدعم المناسبة","Choose the right support channel"),body:l("روابط ديسكورد وتيليجرام وواتساب موجودة في قنوات الدعم أسفل المقال. استخدمها للأسئلة العامة، وخلّي مشاكل الحساب أو أي تفاصيل خاصة في رسالة لبريد الدعم. لا تشارك كلمات المرور أو روابط وأكواد التحقق في أي قناة.","Discord, Telegram, and WhatsApp are listed in Support channels below. Use them for general questions, and email support for account issues or private details. Never share passwords, verification links, or codes in any channel.")},
      {id:"write",title:l("ابعت رسالة جديدة للدعم","Send a new support email"),body:l("بريد التفعيل والتنبيهات للإرسال فقط. افتح رسالة جديدة لبريد الدعم من الرابط أسفل المقال. ابعت وصف المشكلة كنص من غير مرفقات عشان ما تترفضش رسالة كبيرة.","Account and alerts emails only send messages. Use the link below to start a new support email. Describe the issue in text without attachments so an oversized message isn’t rejected.")},
      {id:"include", title:l("إيه اللي تكتبه في الرسالة؟","What to include"),body:l("حط عنوان قصير وواضح، ومعاه رابط الصفحة لو متاح، والخطوات اللي عملتها، ونص الخطأ. ما تبعتش كلمات مرور أو أكواد تفعيل أو استعادة.","Include a short subject, the page URL if available, the steps you took, and the error text. Don’t include passwords, activation links, or reset codes.")},
    ]},
  { slug:"oauth-apps", group:"account", title:l("إنشاء تطبيق OAuth وتسجيل الدخول بعرب كود","Create an OAuth app and sign in with Arab Code"),
    summary:l("سجّل تطبيقك، ارفع شعاره، واربط موقعك بحسابات عرب كود من غير ما تطلب كلمة مرور المستخدم.","Register your app, upload its logo, and let people use their Arab Code account without giving your app their password."),
    terms:"تطبيقات OAuth للمطورين تسجيل الدخول بعرب كود إنشاء ربط برنامج مزود هوية شعار Authorization Code PKCE S256 Callback Client ID Secret userinfo",
    sections:[
      {id:"before-you-start",title:l("قبل ما تبدأ","Before you start"),
       body:l("الميزة دي بتخلي الناس تدخل إلى موقعك بحساب عرب كود؛ مش معناها ربط GitHub أو Google بحسابك عندنا. هتحتاج حساب عرب كود ببريد مفعّل، وتطبيق ويب عنده خادم يحتفظ بسر العميل، ورابط رجوع HTTPS. التطبيق اللي بيشتغل في المتصفح أو الموبايل وحده مش مدعوم حاليًا.",
        "This lets people sign in to your website with Arab Code. It is separate from signing in to Arab Code with GitHub or Google. You need an Arab Code account with a verified email, a web app with a server that can hold a client secret, and an HTTPS callback URL. Browser-only and mobile-only apps aren’t currently supported.")},
      {id:"register",title:l("١. سجّل تطبيقك","1. Register your app"),
       body:l("افتح «الإعدادات ← للمطورين ← تطبيقات OAuth»، واضغط «تسجيل تطبيق جديد». اكتب اسم التطبيق ورابط موقعه ورابط الرجوع الكامل، مثل https://example.com/auth/arabcode/callback. لازم الرابط اللي يبعتُه تطبيقك يطابق المسجّل حرفيًا، بما فيه المسار والشرطة الأخيرة إن وُجدت. بعد الإنشاء، احفظ Client ID وClient Secret. السر بيظهر مرة واحدة؛ خزّنه على الخادم، مش في كود الواجهة أو GitHub.",
        "Open Settings → For developers → OAuth Apps, then register an application. Enter its name, homepage, and full callback URL, such as https://example.com/auth/arabcode/callback. Your app must send the exact registered URL, including the path and any trailing slash. Save the Client ID and Client Secret after registration. The secret is shown once; keep it on your server, not in frontend code or on GitHub."),
       link:{to:"settings/oauth-apps",label:l("افتح تطبيقات OAuth","Open OAuth Apps")}},
      {id:"logo",title:l("٢. حط صورة لتطبيقك","2. Add an app logo"),
       body:l("من «تطبيقاتك»، افتح «تحرير» ثم من «عام» اضغط «رفع صورة». اختار صورة PNG أو JPG أو WebP أو GIF لحد ١ ميجابايت. حدّد الجزء اللي هيتحفظ في نافذة القص، واختار لون الدائرة. الشعار والدائرة بيظهروا بجانب شعار عرب كود على شاشة الموافقة. تقدر تغيّرها أو تشيلها من غير ما تغيّر بيانات الربط أو الأذونات. الأفضل تختار صورة مربّعة وواضحة، لأنها هتكون ظاهرة للمستخدمين.",
        "From Your apps, open Edit, then select Upload logo in General. Pick a PNG, JPG, WebP, or GIF up to 1 MB, crop the area you want, and choose the badge color. The badge appears beside the Arab Code mark on the authorization screen. You can replace or remove it without changing credentials or grants. Use a clear square image that you’re comfortable showing to users.")},
      {id:"authorize",title:l("٣. ابعت المستخدم لشاشة الموافقة","3. Send users to the authorization screen"),
       body:l("خلي زر تسجيل الدخول يوجّه المستخدم إلى /ar/oauth/authorize أو /en/oauth/authorize على arabcode.bmg-inc.web.id. استخدم Authorization Code مع PKCE S256. ابعت client_id وredirect_uri وresponse_type=code وscope=read:user وstate وcode_challenge وcode_challenge_method=S256. ولّد state ومُحقّق PKCE جديدين لكل محاولة، واحتفظ بربطهم بجلسة المستخدم على موقعك.",
        "Point your sign-in button to /ar/oauth/authorize or /en/oauth/authorize on arabcode.bmg-inc.web.id. Use Authorization Code with PKCE S256. Send client_id, redirect_uri, response_type=code, scope=read:user, state, code_challenge, and code_challenge_method=S256. Generate a fresh state and PKCE verifier for each attempt and bind both to the session on your own website.")},
      {id:"exchange",title:l("٤. استبدل الكود واقرأ هوية المستخدم","4. Exchange the code and look up the user"),
       body:l("لما المستخدم يرجع لموقعك، طابق state مع القيمة اللي حفظتها قبل ما تكمل. من الخادم، ابعت POST إلى /api/oauth/token بصيغة application/x-www-form-urlencoded، مع بيانات العميل وgrant_type=authorization_code وcode وcode_verifier ورابط الرجوع نفسه. بعدها اطلب GET /api/oauth/userinfo باستخدام Authorization: Bearer مع رمز الوصول. اربط الحساب المحلي بالحقل id، مش باسم المستخدم. الكود صالح ٣ دقايق ولمرة واحدة، ورمز الوصول صالح ١٥ دقيقة.",
        "When the user returns, compare state with the value you saved before continuing. From your server, POST to /api/oauth/token as application/x-www-form-urlencoded with your client credentials, grant_type=authorization_code, code, code_verifier, and the same callback URL. Then call GET /api/oauth/userinfo with the access token as Authorization: Bearer. Link the local account to id, not the username. The code expires in three minutes and is single-use; the access token lasts 15 minutes."),
       link:{to:"help/articles/oauth-backend",label:l("دليل عملي لربط الباك إند","Read the backend integration guide")}},
      {id:"permissions",title:l("إيه اللي التطبيق بيشوفه؟","What does the app receive?"),
       body:l("التطبيق بياخد معرّف خاص بيه في id. اطلب read:user لقراءة اسم العرض واسم المستخدم ورابط الصورة العامة لو موجودة. اطلب user:email لقراءة البريد الأساسي الموثّق وحالة توثيقه في email وemail_verified، أو عبر GET /api/oauth/user/emails. لو محتاج الاتنين، ابعت scope بقيمة read:user user:email وبينهم مسافة. راجع الصلاحيات اللي رجعت في scope مع رمز الوصول. الطلبات القديمة بقيمة profile بتفضل شغّالة مع اختيار مشاركة الصورة، من غير بريد. مشاركة البريد محتاجة موافقة جديدة. التطبيق ما يقدرش يغيّر بياناتك أو يقرأ كلمة سرك.",
        "The app receives an app-specific id. Request read:user for the display name, username and public picture URL when available. Request user:email for the verified primary address in email and email_verified or via GET /api/oauth/user/emails. For both permissions, set scope to read:user user:email with a space between them. Check the scope returned with the token. Legacy profile requests still support optional picture sharing. Email requires fresh consent. Apps cannot edit your account or read your password.")},
      {id:"troubleshooting",title:l("لو الربط وقف أو عايز تلغي الوصول","Troubleshoot or revoke access"),
       body:l("لو ظهر «طلب تطبيق غير صالح»، راجع رابط الرجوع المسجّل وحقول الطلب. لو المستخدم رفض، خلّيه يرجع لموقعك من غير ما تنشئ جلسة. لو الكود انتهى أو اتستخدم، ابدأ محاولة جديدة. المستخدم يقدر يلغي الإذن من «تطبيقات سمحت لها بالدخول»؛ حذفك للتطبيق يلغي وصوله لكل المستخدمين.",
        "If you see an invalid application request, check the registered callback URL and request parameters. If a user declines, return them to your website without creating a session. If a code expired or was already used, start a new attempt. Users can revoke access under Authorized apps; deleting the app revokes access for everyone.")},
    ]},
  { slug:"oauth-backend", group:"account", title:l("ربط الباك إند بتطبيقات OAuth عرب كود","Connect your backend to Arab Code OAuth"),
    summary:l("صمّم مسار بدء الدخول، ومسار الرجوع، وجلسة موقعك. مع مثال كامل بـ Node.js وExpress وRedis.","Build the sign-in start route, callback, and local session. Includes a complete Node.js, Express, and Redis example."),
    terms:"ربط باك إند باك اند تطبيقات OAuth Express Node.js Redis backend server callback state PKCE S256 OAuth connect integration",
    sections:[
      {id:"architecture",title:l("قبل كتابة الكود: مساران وجلسة","Before you code: two routes and a session"),
       body:l("زر «الدخول بعرب كود» عندك يفتح /auth/arabcode/start. المسار ده يحفظ state ومُحقّق PKCE في جلسة الخادم، ثم يوجّه المتصفح لشاشة موافقة عرب كود. بعد الموافقة يرجع المتصفح إلى /auth/arabcode/callback عندك. الباك إند وحده يبدّل الكود ويقرأ الهوية ثم ينشئ جلسة لموقعك. تقدر تطبّق نفس التصميم بـ Next.js أو Laravel أو Django؛ المثال هنا بـ Express.",
        "Your Sign in with Arab Code button opens /auth/arabcode/start. That route stores state and a PKCE verifier in a server-side session, then sends the browser to Arab Code’s consent page. After consent, the browser returns to /auth/arabcode/callback on your site. Only the backend exchanges the code, looks up the user, and creates a local session. The structure also works in Next.js, Laravel, or Django; the sample uses Express."),
       link:{to:"help/articles/oauth-apps",label:l("إنشاء تطبيق والحصول على بيانات الربط","Register an app and get credentials")}},
      {id:"setup",title:l("١. اضبط الإعدادات على خادمك","1. Configure your server"),
       body:l("سجّل رابط الرجوع الكامل في عرب كود؛ لازم يطابق ARAB_REDIRECT_URI حرفيًا. المثال يستخدم Node.js 22 أو أحدث وRedis خاص بجلسات موقعك. شغّله خلف خادم HTTPS عكسي على نفس الجهاز يضبط X-Forwarded-Proto، وخلي منفذ Node داخليًا. حط القيم الحقيقية في أسرار الاستضافة، واستخدم SESSION_SECRET عشوائي منفصل لا يقل عن ٣٢ حرفًا.",
        "Register the full callback URL in Arab Code; it must exactly match ARAB_REDIRECT_URI. The example uses Node.js 22 or later and a private Redis service for your sessions. Run it behind a same-host HTTPS reverse proxy that sets X-Forwarded-Proto and keep the Node port private. Put real values in your host’s secret manager, and generate a separate random SESSION_SECRET at least 32 characters long."),
       code:{language:"sh",source:"npm install express express-session redis connect-redis\n\n# Put the next five lines in your private .env file, then replace the placeholders:\nARAB_CLIENT_ID=replace-with-client-id\nARAB_CLIENT_SECRET=replace-with-client-secret\nARAB_REDIRECT_URI=https://example.com/auth/arabcode/callback\nSESSION_SECRET=replace-with-a-separate-random-secret\nREDIS_URL=redis://127.0.0.1:6379\n\n# Save the JavaScript below as server.mjs, then run:\nnode --env-file=.env server.mjs"}},
      {id:"routes",title:l("٢. نفّذ بدء الدخول ومسار الرجوع","2. Implement the sign-in start and callback"),
       body:l("المثال يولّد state مختلفًا لكل محاولة، ويستخدم PKCE S256. عند الرجوع، يتحقق من state قبل أي طلب إلى عرب كود، ثم يرسل الكود مع code_verifier وبيانات العميل إلى POST /api/oauth/token. يستخدم رمز الوصول من الخادم مع GET /api/oauth/userinfo، ويجدّد جلسة موقعك بعد النجاح. لا تضع Client Secret أو رمز الوصول في المتصفح.",
        "The example generates fresh state for every attempt and uses PKCE S256. On return it checks state before making any Arab Code request, then sends the code with code_verifier and client credentials to POST /api/oauth/token. The server calls GET /api/oauth/userinfo with the access token and regenerates the local session after success. Never put the client secret or access token in the browser."),
       code:{language:"js",source:oauthServerExample.trimEnd()}},
      {id:"local-account",title:l("٣. اربط الهوية بحساب موقعك","3. Map the identity to a local account"),
       body:l("المثال يعرض جلسة المستخدم في /me. في تطبيق حقيقي، اعمل جدول ربط بين معرّف المستخدم عندك وبين (المزوّد، Client ID، id اللي رجع من عرب كود)، وخلي الثلاثي فريدًا. لما نفس الهوية ترجع، افتح نفس الحساب المحلي. ما تربطش حسابًا موجودًا تلقائيًا بمجرد تطابق الاسم أو اسم المستخدم. لو هتتيح ربط حساب موجود، اطلب من صاحبه إنه يكون مسجّل الدخول عندك ويؤكد الربط.",
        "The sample shows the session in /me. For a real app, store a unique mapping from (provider, Client ID, Arab Code id) to your local user ID. Returning identities should sign in to the same local account. Never auto-link an existing account by matching a display name or username. Offer explicit linking to someone who is already signed in locally.")},
      {id:"test-flow",title:l("٤. اختبر الموافقة والرفض","4. Test approval and denial"),
       body:l("افتح /auth/arabcode/start من نطاق موقعك. بعد الموافقة لازم /me يعرض الجلسة. جرّب الرفض كمان: مفيش جلسة جديدة. جرّب تغيير state في بيئة الاختبار: الطلب لازم يُرفض قبل طلب توكن. لو تبادل الكود فشل، راجع تطابق رابط الرجوع، وبيانات العميل، ومُحقّق PKCE؛ الكود صالح ٣ دقايق ولمرة واحدة. ما تسجّلش الكود أو الأسرار في سجلات التطبيق أو الخادم العكسي.",
        "Open /auth/arabcode/start on your domain. After approval, /me should show the session. Also test denial: there should be no new session. In your test environment, change state: the callback should fail before requesting a token. If the exchange fails, check the exact callback URL, credentials, and PKCE verifier. The code lasts three minutes and is single-use. Don’t log the code or secrets in app or reverse-proxy logs.")},
    ]},
  ...additionalGuides,
];
export function sectionLink(section: Section, lang: HelpLang) {
  if (section.link) return { href: "/"+lang+"/"+section.link.to, label: section.link.label[lang] };
  if (section.signIn) return { href: "/"+lang+"/login", label: section.signIn[lang] };
}
export const helpPath = (lang: HelpLang, slug?: string) => "/" + lang + "/help" + (slug ? "/articles/" + slug : "");
export const helpIndex = (lang: HelpLang) => helpGuides.map(g => ({
  slug:g.slug, title:g.title[lang], summary:g.summary[lang],
  groupId:g.group, group:helpGroups.find(x=>x.id===g.group)!.title[lang],
  index:[g.terms,g.title.ar,g.title.en,...g.sections.flatMap(s=>[s.title[lang],s.body[lang]])].join(" "),
}));
