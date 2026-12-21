import type { Metadata } from "next";
import { Mark } from "../../Preferences";
import { seoMetadata, type SeoLang } from "../../../lib/seo";
import { siteOrigin } from "../../../lib/site";
import styles from "./privacy.module.css";

type Props = { params: Promise<{ lang: string }> };
const email = "s.arabcode@gmail.com";
const urls = {
  ar: siteOrigin + "/ar/privacy",
  en: siteOrigin + "/en/privacy",
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const lang: SeoLang = (await params).lang === "en" ? "en" : "ar";
  const en = lang === "en";
  return seoMetadata({
    lang,
    title: en ? "Privacy Policy | Arab Code" : "سياسة الخصوصية | Arab Code",
    description: en
      ? "How Arab code uses and protects sign-in data and how to request deletion of your account."
      : "كيف تستخدم منصة Arab code بيانات تسجيل الدخول وتحميها، وكيف تطلب حذف حسابك وبياناتك.",
    path: "/" + lang + "/privacy",
    pathFor: (other) => "/" + other + "/privacy",
  });
}

export default async function PrivacyPage({ params }: Props) {
  const { lang } = await params;
  const en = lang === "en";
  const t = (ar: string, english: string) => en ? english : ar;
  const home = en ? "/en" : "/ar";
  const other = en ? "ar" : "en";
  const sections = [
    {
      title: t("المشاريع والملف العام", "Projects and public profiles"),
      paragraphs: [
        t("نخزّن اسم المستخدم العام والنبذة والأعمال والتفاعلات لعرضها وإدارة حسابك. نختار معرّفًا مستعارًا منفصلًا عن بيانات الدخول ويمكنك تغييره. يستطيع أي زائر رؤية صفحتك العامة وأعمالك المنشورة وتعليقاتك. تظهر الملفات المنشورة مجانًا للجميع. لا تضع فيها أسرارًا. تبقى المسودات وملفات المنتجات المدفوعة وقائمة المحفوظات خاصة بك. يصل إشعار بالإعجاب أو المتابعة إلى صاحب الحساب.",
          "We store your public handle, bio, works and interactions to display content and manage your account. We assign a pseudonym separate from sign-in data. You can change it. Visitors can see your public profile, published works and comments. Free published source files are public. Keep secrets out of them. Drafts, paid product files and your saved list are private. Likes and follows notify the account owner."),
        t("اسم العرض والنبذة وصورتا الملف والغلاف وروابط المواقع والمشاريع وحسابات التواصل التي تضيفها عامة. نعيد ترميز الصور الجديدة ونحفظها في Supabase Storage، وتُعرض عبر عرب كود. قد تبقى بعض الصور القديمة على ImgBB إلى أن يتم ترحيلها. عند الاستبدال أو الإزالة، لا نؤكد نجاح الطلب قبل حذف الصورة السابقة من المضيف.",
          "Your chosen display name, bio, profile photo, cover and any website, project and social links you add are public. We re-encode new photos and store them in Supabase Storage, serving them through Arab Code. Some older photos may remain on ImgBB until they can be migrated. We confirm replacements and removals only after the previous photo is deleted from its host."),
        t("عندما تتضمن النبذة صورًا أو شارات خارجية، يطلبها متصفح الزائر من مواقع الاستضافة مباشرةً دون إرسال رابط الصفحة. قد تتلقى تلك المواقع عنوان الشبكة وتعدّ مرات العرض.",
          "For external images or badges embedded in a bio, the visitor’s browser contacts the image host directly without sending the referring page. The host may receive the visitor’s IP address and count views."),
        t("يمكنك حذف أعمالك وتعليقاتك أو إلغاء النشر. نخزّنها حتى تُحذف أو يُحذف الحساب. عند حذف تعليق أساسي تُحذف معه كل الردود المتفرعة منه، بما فيها ردود المستخدمين الآخرين. لا يزيل الحذف النسخ التي نزّلها آخرون. عند استخدام المحادثة نرسل نص رسائلك وسياق المحادثة الأخير إلى مزوّد خارجي لمعالجة طلبات الذكاء الاصطناعي وتوليد الرد. عند البحث في المنصة قد نُرفق وصفًا مختصرًا للأعمال المنشورة ذات الصلة. لا نرسل بيانات تسجيل دخولك ضمن الطلب. يحتفظ المتصفح بالمحادثات في جلسة التبويب لهذا الحساب. يمكنك حذفها من المحادثات. لا تُدخل أسرارًا أو بيانات شخصية.",
          "You can delete works and comments or unpublish works. We keep them until deleted or your account is removed. Deleting a top-level comment also deletes all replies in its thread, including replies by other users. Deletion cannot remove copies others downloaded. When you use chat, we send your messages and recent conversation context to an external AI processing service to generate a reply. Platform searches may include short descriptions of relevant public works. We do not include sign-in data. Chat history is kept in your tab session for this account and can be deleted from chat history. Do not include secrets or personal data.")
      ],
    },
    {
      title: t("فحص السلامة ومراجعة البلاغات", "Safety screening and report review"),
      paragraphs: [
        t(
          "عند إرسال رسالة للمساعد، نستخدم Groq لفحص نص الرسالة الحالية بحثًا عن مخالفات محتملة، بما فيه أي نص من ملف أدرجته داخل الرسالة. فحص السلامة لا يرسل سجل المحادثة السابق أو ملفات منفصلة، ولا يفحص المسودات غير المُرسلة. هذا الفحص منفصل عن معالجة المحادثة لتوليد الرد كما هو موضّح أعلاه.",
          "When you send the assistant a message, we use Groq to screen the current message for possible policy violations, including any file text you inserted into it. This safety check does not send earlier chat messages or separate files, or screen unsent drafts. Screening is separate from the chat processing described above that generates a reply.",
        ),
        t(
          "نستخدم Groq أيضًا لفحص المحتوى عند نشر عمل أو إرسال تعليق للنشر. المسودات المحفوظة لا تدخل في هذا الفحص. إذا أُبلغ عن محادثة، نسجّل معلومات محدودة مثل اسم المستخدم وفئة البلاغ وتوقيته؛ المشرفون المخوّلون لا يرون نص الرسالة أو سجل المحادثة من البلاغ. وقد يتضمن بلاغ العمل أو التعليق رابطًا للمحتوى المنشور. يراجع فريق الإشراف البلاغات، ولا ينتج عن الفحص وحده حظر حساب أو إجراء تأديبي تلقائي.",
          "We also use Groq to screen content when a work is published or a comment is submitted for publication. Saved drafts are not screened. If a chat is flagged, we record limited information such as the account handle, report category and time; authorized staff do not see the message or chat transcript in the report. A work or comment report may link to the published content. Staff review reports, and screening alone does not automatically ban an account or impose disciplinary action.",
        ),
      ],
    },
    {
      title: t("تسجيل الدخول باستخدام Google", "Signing in with Google"),
      paragraphs: [
        t(
          "عندما تختار تسجيل الدخول باستخدام Google، نطلب إذنك للوصول إلى معلومات حسابك الأساسية عبر صلاحيات openid وemail وprofile. نستخدم معرّف حساب Google واسم العرض وعنوان بريدك الإلكتروني وحالة تأكيده. لا نطلب الوصول إلى رسائل Gmail أو ملفات Google Drive أو جهات الاتصال.",
          "When you choose Google sign-in, we request access to basic account information through the openid, email and profile scopes. We use your Google account ID, display name, email address and email verification status. We do not request access to Gmail messages, Google Drive files or contacts.",
        ),
        t(
          "نتحقق من هويتك ومن تأكيد البريد الإلكتروني، ثم ننشئ حسابك عند أول دخول. عند عودتك نستخدم المعرّف للتعرّف على حسابك ونحدّث الاسم والبريد الظاهرين لك. نستخدم بيانات Google فقط لتسجيل الدخول وإدارة حسابك وحمايته. لا نبيع هذه البيانات ولا نستخدمها للإعلانات أو لتدريب نماذج الذكاء الاصطناعي.",
          "We verify your identity and email status and create your account on your first sign-in. When you return, we use the ID to find your account and update the name and email shown to you. We use Google data only to sign you in, manage your account and protect it. We do not sell this data or use it for advertising or AI model training.",
        ),
      ],
    },
    {
      title: t("الدخول باستخدام GitHub أو البريد الإلكتروني", "GitHub and email sign-in"),
      paragraphs: [
        t(
          "عند الدخول باستخدام GitHub، نقرأ معرّف حسابك واسم المستخدم وقائمة عناوين البريد الإلكتروني لاختيار عنوانك الأساسي المؤكّد. نستخدم هذه المعلومات لإنشاء حسابك والتعرّف عليك عند العودة. لا نطلب صلاحية الوصول إلى مستودعاتك الخاصة.",
          "When you use GitHub, we read your account ID, username and email list to select your verified primary email. We use these details to create your account and recognize you when you return. We do not request access to private repositories.",
        ),
        t(
          "عند التسجيل بالبريد الإلكتروني، تقدّم اسم مستخدم وعنوان بريد وكلمة مرور. نخزّن قيمة مُجزّأة لكلمة المرور باستخدام scrypt. لا نحفظ كلمة المرور نفسها. لا يمكن إنشاء حساب جديد بعنوان بريد مرتبط بحساب موجود. لا نربط الحسابات الحالية تلقائيًا.",
          "If you register by email, you provide a username, email address and password. We store a salted scrypt hash of the password and never save the password itself. An email already associated with an account cannot be used to create another one. Existing accounts are not automatically linked.",
        ),
      ],
    },
    {
      title: t("تخزين البيانات ومشاركتها", "Storage and sharing"),
      paragraphs: [
        t(
          "تستضيف Vercel الموقع وتعالج طلبات الويب، بما فيها عنوان الشبكة وبيانات تسجيل الدخول اللازمة لتنفيذ الطلب. نستخدم خدمات Cloudflare لتشغيل واجهة التخزين وقاعدة بيانات D1. نعتمد على هاتين الخدمتين لمعالجة البيانات اللازمة لتشغيل المنصة وحمايتها.",
          "Vercel hosts the site and processes web requests, including your IP address and the sign-in data needed to handle the request. Cloudflare runs our storage service and D1 database. These providers process data to operate and secure the platform.",
        ),
        t(
          "نشفّر الاسم والبريد الإلكتروني قبل تخزينهما. نحتفظ بنوع تسجيل الدخول وحالة تأكيد البريد وتاريخ إنشاء الحساب، ونحوّل معرّف Google أو GitHub إلى قيمة مشتقة بمفتاح سرّي لمطابقة الحساب. تُستخدم رموز المزوّد أثناء التحقق فقط ولا تُحفظ في قاعدة بيانات الحسابات.",
          "We encrypt your name and email before storage. We keep the sign-in method, email verification status and account creation date. We store a keyed hash of your Google or GitHub ID to match your account. We use provider tokens during authentication and do not save them in our account database.",
        ),
      ],
    },
    {
      title: t("ملفات تعريف الارتباط وأمان الحساب", "Cookies and account security"),
      paragraphs: [
        t(
          "نستخدم ملف تعريف ارتباط مؤقتًا لمدة 10 دقائق لإتمام تسجيل الدخول عبر المزوّد. تنتهي جلسة المنصة بعد 7 أيام أو عند تسجيل الخروج، وتُلغى الجلسة السابقة في المتصفح عند إصدار جلسة جديدة. نستخدم قيماً مشتقة من عنوان الشبكة أو معرّف الدخول لعدّ المحاولات في فترات من 15 دقيقة والحدّ من إساءة الاستخدام. ننظّف السجلات المنتهية على دفعات.",
          "We use a temporary cookie for up to 10 minutes to complete provider sign-in. A session expires after 7 days or when you sign out. A new session replaces the previous one in that browser. To limit abuse, we use keyed hashes derived from your IP address or login identifier to count attempts in 15-minute windows. We clear expired records in batches.",
        ),
        t(
          "نتذكّر لغتك والمظهر الذي تختاره باستخدام ملفات تعريف ارتباط لمدة تصل إلى سنة. قد يظل اختيار المظهر في التخزين المحلي إلى أن تغيّره أو تمسح بيانات الموقع في متصفحك.",
          "We remember your language and theme using cookies for up to a year. Your theme may also remain in local storage until you change it or clear site data in your browser.",
        ),
      ],
    },
  ];
  return (
    <>
      <header className={styles.top}>
        <div className={`wrap ${styles.row}`}>
          <a className="brand" dir="ltr" href={home}><Mark />Arab code</a>
          <a lang={other} href={`/${other}/privacy`} hrefLang={other}>
            {t("English", "العربية")}
          </a>
        </div>
      </header>
      <main className={styles.article}>
        <h1>{t("سياسة الخصوصية", "Privacy Policy")}</h1>
        <time dateTime="2026-12-18">
          {t("آخر تحديث في 18 ديسمبر 2026", "Last updated December 18, 2026")}
        </time>
        <p>{t(
          "تدير شركة Bmg, Inc. منصة Arab code، وهي مجتمع للمطوّرين العرب. يمكنك تصفّح الصفحة الرئيسية وتجربة أمثلة الأكواد دون إنشاء حساب. توضّح هذه السياسة ما يحدث لبياناتك عند زيارة الموقع أو تسجيل الدخول.",
          "Bmg, Inc. operates Arab code, a community for Arab developers. You can browse the homepage and try code examples without an account. This policy explains what happens to your data when you visit the site or sign in.",
        )}</p>
        {sections.map(({ title, paragraphs }) => (
          <section key={title}>
            <h2>{title}</h2>
            {paragraphs.map((text) => <p key={text}>{text}</p>)}
          </section>
        ))}
        <section id="deletion">
          <h2>{t("مدة الاحتفاظ بالبيانات وحذف الحساب", "Data retention and account deletion")}</h2>
          <p>
            {t("نحتفظ ببيانات الملف الشخصي ما دام حسابك قائمًا. يمكنك إلغاء ربط المنصة من ", "We keep your profile data while your account exists. You can revoke access from ")}
            <a href="https://myaccount.google.com/connections">{t("إعدادات حساب Google", "your Google Account settings")}</a>
            {t("، لكن إلغاء الربط وحده لا يحذف بياناتك المخزّنة في Arab code.", ". Revoking access alone does not delete data already stored in Arab code.")}
          </p>
          <p>
            {t("لطلب حذف حسابك وبياناته، أو لتصحيح معلوماتك أو الاستفسار عن الخصوصية، راسلنا من البريد المرتبط بحسابك على ", "To request deletion of your account and its data, correct your information or ask a privacy question, contact us from your registered address at ")}
            <a dir="ltr" href={`mailto:${email}`}>{email}</a>
            {t(". حدّد طريقة تسجيل الدخول التي استخدمتها. نتحقّق من ملكية الحساب قبل حذف بياناته والجلسات المرتبطة به. لا ترسل كلمة مرورك أو رموز التحقق.", ". Tell us which sign-in method you used. We verify account ownership before deleting the account data and associated sessions. Never send passwords or verification codes.")}
          </p>
        </section>
      </main>
      <footer>
        <div className="wrap">
          <a className="policyLink" href={home}>{t("العودة إلى الرئيسية", "Back to home")}</a>
          <span dir="ltr">© 2026 Bmg, Inc.</span>
        </div>
      </footer>
    </>
  );
}
