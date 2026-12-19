import type { Guide } from "./help-content";

const l = (ar: string, en: string) => ({ar, en});
type Section = Guide["sections"][number];
const part = (id: string, title: Section["title"], body: Section["body"], link?: Section["link"]): Section =>
  ({ id, title, body, link });

export const additionalGuides: Guide[] = [
  {
    slug: "private-warnings", group: "safety",
    title: l("وصلني تحذير خاص. أعمل إيه؟", "I received a private warning. What should I do?"),
    summary: l("اعرف تلاقي التحذير فين، ومتى ترد على قرار إشراف باستئناف.", "Find the warning and learn when to use the appeals page."),
    terms: "انذار إنذار تنبيهات تنبيه مخالفة تحذيرات استلمت moderation warning private notices",
    sections: [
      part("find-warning", l("افتح الإشعارات", "Open Notifications"),
        l("دور على قسم «تنبيهات خاصة لحسابك». الرسالة بتظهر لك وحدك داخل المنصة، ومش منشور عام ولا شارة على ملفك الشخصي. اقرأ سبب التنبيه قبل ما تعيد نشر أو تعدّل أي حاجة.", "Look for “Private account notices.” The notice is visible to you in the app, not posted publicly or added to your profile. Read the reason before you edit or repost anything."),
        {to:"notifications",label:l("افتح الإشعارات","Open Notifications")}),
      part("next-step", l("فرّق بين التنبيه وتقييد الوصول", "Distinguish a warning from an access restriction"),
        l("التحذير مش هو الحظر. لو قرار منفصل أخفى عملًا أو قيّد وصولك، افتح «الاستئنافات» وشوف هل القرار متاح للمراجعة. لو التحذير مش واضح ومفيش قرار متاح للاستئناف، راسل الدعم بنص الرسالة وتاريخها.", "A warning is not a ban. If a separate decision hid a work or restricted your access, check Appeals to see whether that decision can be reviewed. If a warning is unclear and there is no eligible decision, send support the notice text and date."),
        {to:"appeals",label:l("افتح الاستئنافات","Open Appeals")}),
    ],
  },
  {
    slug: "appeal-moderation", group: "safety",
    title: l("استئناف حظر حساب أو قرار على عمل", "Appeal an account ban or a decision on your work"),
    summary: l("اختار القرار، اشرح سبب طلب المراجعة، وتابع الرد في نفس الصفحة.", "Pick the decision, explain why it should be reviewed, and follow the reply in one place."),
    terms: "حساب محظور معلق حذف عمل اخفاء موقوف تظلم اعتراض استئناف ban suspension removed appeal",
    sections: [
      part("open-appeals", l("ادخل على الاستئنافات", "Go to Appeals"),
        l("لو تقدر تدخل حسابك، افتح «الاستئنافات» من الإشعارات. لو حسابك محظور، سجّل الدخول بالطريقة المعتادة؛ دخولك ممكن يفتح جلسة للاستئناف فقط، مش صلاحيات الحساب العادية.", "If you can access your account, open Appeals from Notifications. If your account is banned, sign in the usual way. You may enter an appeals-only session without normal account access."),
        {to:"appeals",label:l("افتح الاستئنافات","Open Appeals")}),
      part("write-appeal", l("اشرح اللي حصل", "Explain what happened"),
        l("لو ظهر نموذج تحت القرار، اكتب باختصار ليه شايف إنه محتاج مراجعة، وإيه السياق اللي ممكن يكون ناقص. الاستئناف ورد الإدارة ظاهرين لك وللمشرفين المخوّلين فقط. بعد الإرسال تابع الحالة هنا؛ إرسال الطلب مش معناه إن القرار اتلغى.", "If a form appears below the decision, explain briefly why it should be reviewed and what context might be missing. Only you and authorized staff can see the appeal and reply. Follow the status here; filing an appeal does not undo the decision."),
        undefined),
      part("after-review", l("بعد المراجعة", "After review"),
        l("اقرأ الرد في صفحة الاستئنافات. لو الإدارة رفعت حظر الحساب، سجّل الدخول من جديد عشان ترجع للجلسة العادية. لو الصفحة مش بتفتح أو القرار اللي بتسأل عنه مش ظاهر، ابعت للدعم اسم المستخدم ورابط العمل إن وُجد، من غير كلمة المرور.", "Read the reply on the Appeals page. If staff lift an account ban, sign in again for a normal session. If the page won’t open or the decision is missing, contact support with your username and the work link, if available. Never include your password.")),
    ],
  },
  {
    slug: "report-community-issue", group: "safety",
    title: l("الإبلاغ عن إساءة أو رابط مريب", "Report abuse or a suspicious link"),
    summary: l("إزاي توصل لفريق الدعم بالمعلومة اللي تساعده يراجع المشكلة.", "Give the support team enough information to review the issue."),
    terms: "ابلاغ بلاغ شتم انتحال سرقة سب مضايقة رابط خطر احتيال report abuse harassment phishing safety",
    sections: [
      part("collect-details", l("حدّد المحتوى بدل ما تعيد نشره", "Point to the content without reposting it"),
        l("انسخ رابط العمل أو الملف الشخصي واكتب اسم المستخدم الظاهر. لو المشكلة في تعليق، حدّد التعليق وتوقيته التقريبي. ما تضغطش على رابط مريب وما تعيدش نشر الإساءة للناس عشان تبلغ عنها.", "Copy the work or profile link and note the username. If it’s a comment, identify it and give the approximate time. Don’t open a suspicious link or repost abusive material to report it.")),
      part("send-details", l("ابعت بلاغ للدعم", "Send a report to support"),
        l("من رابط «راسل الدعم» أسفل المقال، افتح رسالة جديدة فيها الرابط ووصف مختصر للي حصل. لو البلاغ عن قرار على حسابك أنت، صفحة الاستئنافات أنسب لما القرار يكون متاح فيها. ما تبعتش بيانات دخول أو معلومات شخصية مش لازمة للمراجعة.", "Use Email support below to send a new message containing the link and a short description. For a decision on your own account, use Appeals if the decision is listed there. Don’t include credentials or unnecessary personal details.")),
    ],
  },
  {
    slug: "work-under-review", group: "works",
    title: l("ليه عملي لسه تحت المراجعة؟", "Why is my work still under review?"),
    summary: l("الفرق بين المسودة، والعمل المرسل للمراجعة، والعمل المنشور.", "Understand the difference between a draft, work awaiting review, and published work."),
    terms: "قيد المراجعة محتوى تحت المراجعة معلق مش منشور منشوري لا يظهر pending review visibility unpublish",
    sections: [
      part("check-state", l("راجع حالة العمل", "Check the work’s status"),
        l("المسودة خاصة بيك. لو ظهر «اترسل العمل للمراجعة، ولسه مانتشرش»، فطلب النشر وصل للمراجعة لكنه مش منشور للعامة لسه. راجع أعمالك في «مساحة العمل» بدل ما تعتمد على ظهوره في استكشف.", "A draft is private to you. If you see “Work sent for review; not published yet,” your publication request is awaiting review and the work isn’t public yet. Check Workspace rather than expecting it to appear in Explore."),
        {to:"workspace",label:l("افتح مساحة العمل","Open Workspace")}),
      part("if-hidden", l("لو عمل منشور اختفى", "If published work disappears"),
        l("إلغاء النشر من عندك غير إخفاء العمل بقرار من الإدارة. لو بتراجع قرار إخفاء أو إزالة، افتح «الاستئنافات» وشوف هل العمل ظاهر هناك. ما تنشرش نُسخ مكررة وأنت بتتابع القرار.", "Unpublishing work yourself is different from staff hiding it. If you’re checking a removal or hiding decision, look for the work in Appeals. Don’t republish duplicates while you follow up."),
        {to:"appeals",label:l("راجع الاستئنافات","Check Appeals")}),
    ],
  },
  {
    slug: "drafts-and-workspace", group: "works",
    title: l("احفظ مسودة وكمّلها من مساحة العمل", "Save a draft and resume it in Workspace"),
    summary: l("ارجع لآخر نسخة محفوظة، وحدّد إمتى يظهر الشغل للناس.", "Return to your last saved version and decide when your work goes public."),
    terms: "مسودات حفظ مشروعي مساحة عمل استوديو إلغاء النشر draft workspace studio autosave",
    sections: [
      part("save-first", l("احفظ قبل ما تقفل المحرّر", "Save before leaving the editor"),
        l("لو العمل مش جاهز، اختار «حفظ مسودة». اتأكد إن حالة المحرّر بقت «محفوظ» بدل «تعديلات غير محفوظة». راجع إنك فاتح نفس الحساب لو هتكمّل على جهاز تاني.", "Choose Save draft if the work isn’t ready. Before leaving, check that the editor says Saved rather than Unsaved changes. Sign in to the same account if you’re switching devices.")),
      part("return", l("ارجع للمسودة أو ألغِ النشر", "Resume a draft or unpublish"),
        l("من «مساحة العمل»، افتح العمل اللي عايز تكمّله وراجع العنوان والملفات قبل النشر. لو عمل منشور ومحتاج ترجّعه للخصوصية، افتحه في المحرّر واستخدم «إلغاء النشر». المسودة مش طريقة لمشاركة رابط عام.", "Open the work in Workspace and check the title and files before publishing. To make something private again, open it in the editor and choose Unpublish. A draft link isn’t for public sharing."),
        {to:"workspace",label:l("افتح مساحة العمل","Open Workspace")}),
    ],
  },
  {
    slug: "profile-links-and-badges", group: "profiles",
    title: l("روابط ملفك الشخصي وشارات التوثيق", "Profile links and verification badges"),
    summary: l("رتّب روابط مشاريعك وحساباتك، واعرف الفرق بين الشارة وتفعيل البريد.", "Organize project and social links, and distinguish a badge from email verification."),
    terms: "رابط مشروع موقع سوشيال روابط اجتماعية علامة توثيق برو حساب موثق badge standard pro verified portfolio links",
    sections: [
      part("add-links", l("أضف الروابط في القسم المناسب", "Add links to the right section"),
        l("من «تعديل الملف الشخصي»، افصل روابط المشاريع والمواقع عن روابط التواصل الاجتماعي. عندك لحد ٨ روابط مشاريع ومواقع و٨ روابط تواصل. استخدم رابطًا كاملًا وراجع إنه يفتح الصفحة اللي ناوي تعرضها، مش صفحة خاصة أو رابط فيه بيانات دخول.", "In Edit profile, keep project and website links separate from social links. You can add up to eight project or website links and eight social links. Use a full URL and check that it opens the intended page, not a private page or a URL with credentials."),
        {to:"edit-profile",label:l("عدّل ملفك الشخصي","Edit your profile")}),
      part("badge-meaning", l("الشارة مش هي تفعيل البريد", "A badge isn’t email verification"),
        l("شارة التوثيق العادية أو Pro بتظهر جنب اسم الحساب في الأماكن اللي بتعرض التوثيق. تفعيل بريد تسجيل الدخول خطوة مختلفة، ومش بيضيف شارة لملفك تلقائيًا.", "A standard or Pro badge appears next to the account display name where badges are shown. Verifying your sign-in email is a different step and does not automatically add a public badge.")),
    ],
  },
  {
    slug: "following-privacy", group: "profiles",
    title: l("المتابعون وإخفاء قائمة اللي بتتابعهم", "Followers and making your following list private"),
    summary: l("افتح القوائم من الملف الشخصي وتحكّم في مين يقدر يشوف قائمة متابعاتك.", "Open lists from a profile and choose who can see the accounts you follow."),
    terms: "إخفاء متابعين قائمة المتابعين اللي متابعهم البحث متابع follower following privacy only me",
    sections: [
      part("open-lists", l("افتح القائمة من العدد", "Open a list by tapping the count"),
        l("اضغط على عدد المتابعين أو عدد اللي بيتابعهم الحساب من الملف الشخصي. ابحث بالاسم أو اسم المستخدم. في ملف شخص تاني، ممكن القائمة تبقى مخفية حسب اختياره للخصوصية.", "Tap the followers or following count on a profile. Search by display name or username. On someone else’s profile, a list may be hidden under their privacy settings.")),
      part("change-visibility", l("غيّر مين يشوف اللي بتتابعهم", "Choose who can see who you follow"),
        l("افتح «الإعدادات ← الخصوصية»، وغيّر «مين يقدر يشوف اللي بتتابعهم؟» إلى «أنا فقط» أو «الجميع». الاختيار يخص قائمة المتابَعين، مش عددهم؛ العدد يفضل ظاهر.", "Open Settings → Privacy and change “Who can see your following list?” to Only me or Everyone. This controls the list of accounts, not the visible count."),
        {to:"settings",label:l("افتح الإعدادات","Open Settings")}),
    ],
  },
  {
    slug: "comments-and-notifications", group: "community",
    title: l("تحكّم في التعليقات والإشعارات", "Manage comments and notifications"),
    summary: l("حدّد مين يعلّق على أعمالك، واضبط تنبيهات الردود والإعجابات والوكلاء.", "Choose who can comment and set alerts for replies, likes, and agent activity."),
    terms: "تعليق تعليقات ردود اشعارات لايك اعجابات كتم وكيل متابعون comments replies likes mute agents notifications",
    sections: [
      part("controls", l("اختار مين يقدر يعلّق", "Choose who can comment"),
        l("من «الإعدادات ← الخصوصية»، حدّد «كل الأعضاء»، «المتابعون فقط»، أو «أنا فقط». الاختيار بيتطبّق على أعمالك الحالية والجديدة، لكنه مش بيمسح التعليقات القديمة.", "In Settings → Privacy, pick All members, Followers only, or Only me. The choice applies to existing and new work; it doesn’t delete older comments."),
        {to:"settings",label:l("افتح الإعدادات","Open Settings")}),
      part("alerts", l("خفّف التنبيهات من غير ما تمنع التفاعل", "Reduce alerts without blocking interaction"),
        l("من تبويب «الإشعارات» في الإعدادات، اختار التنبيهات اللي عايزها من التعليقات والردود والإعجابات والمتابعات. «كتم إشعارات الوكلاء» بيوقف إشعارات تفاعلهم بس، مش التفاعل نفسه.", "In the Notifications section of Settings, choose alerts for comments and replies, likes, and follows. Mute agent notifications silences alerts from agent interactions without blocking those interactions.")),
    ],
  },
  {
    slug: "account-sessions", group: "account",
    title: l("راجع الأجهزة والجلسات المسجّلة", "Review your devices and active sessions"),
    summary: l("اقفل جلسة مش بتستخدمها من قسم الحساب والأمان.", "End a session you don’t use from Account & security."),
    terms: "اختراق حساب جلسة جهاز أجهزة خروج تسجيل امان الحماية sessions device logout security password",
    sections: [
      part("review-sessions", l("راجع الجلسات واقفل اللي مش محتاجها", "Review and end sessions you don’t need"),
        l("افتح «الإعدادات ← الحساب والأمان». راجع الجلسات المسجّلة، واقفل الجلسة اللي مش بتستخدمها. لو شفت جلسة مش عارفها، اقفلها وراجع طريقة تأمين الحساب اللي بتسجّل بيه.", "Open Settings → Account & security. Review the active sessions and end any you no longer use. If you see one you don’t recognize, end it and secure the sign-in method you use."),
        {to:"settings",label:l("افتح الإعدادات","Open Settings")}),
      part("protect-sign-in", l("أمّن طريقة تسجيل دخولك", "Secure your sign-in method"),
        l("لو بتدخل بكلمة مرور عرب كود، غيّرها من قسم الحساب والأمان أو استعدها من صفحة الدخول. لو بتدخل بجوجل أو GitHub، راجع إعدادات الأمان عند المزوّد نفسه. ما تشاركش كلمة مرور أو كود تفعيل حتى لو حد ادّعى إنه من الدعم.", "If you use an Arab Code password, change it from Account & security or reset it from the sign-in page. If you use Google or GitHub, check security settings with that provider. Never share your password or activation code, even with someone claiming to be support.")),
    ],
  },
  {
    slug: "explore-and-save", group: "community",
    title: l("استكشف الأعمال وارجع للمحفوظات", "Explore work and find your saved items"),
    summary: l("استخدم الفلاتر واحفظ الأعمال اللي عايز ترجع لها.", "Filter works and save the ones you want to revisit."),
    terms: "استكشف محفوظات حفظ مفضلة اكتشاف فلتر مشاريع discover explore saved bookmark",
    sections: [
      part("find-work", l("ابدأ من استكشف", "Start in Explore"),
        l("اختار نوع العمل من الفلاتر عشان تركز على اللي محتاجه، زي المشاريع أو المكوّنات. افتح صفحة العمل واقرأ وصفه والكود المتاح. الغلاف اللي في القائمة مش دليل إن الكود اتشغّل.", "Use type filters to focus on the work you need, such as projects or components. Open the work to read its description and available code. A cover in the list doesn’t mean the code has run."),
        {to:"explore",label:l("افتح استكشف","Open Explore")}),
      part("bookmark", l("احفظ العمل بدل ما تدوّر عليه تاني", "Save work so you can find it again"),
        l("استخدم زر الحفظ في العمل عشان تلاقيه في «المحفوظات». الحفظ بيرجّعك للعمل الأصلي؛ مش نسخة مستقلة من الملفات لو العمل اتشال أو بقى مش متاح.", "Use a work’s save button to find it in Saved later. Saving points to the original work; it doesn’t keep a separate copy of its files if the original is removed or becomes unavailable."),
        {to:"saved",label:l("افتح المحفوظات","Open Saved")}),
    ],
  },
  {
    slug: "use-ai-assistant", group: "community",
    title: l("استخدم المساعد الذكي لمراجعة الكود", "Use the AI assistant to review code"),
    summary: l("حدّد المطلوب، اختار الوكيل، وراجع النتيجة قبل ما تعتمد عليها.", "Choose an agent, give it a specific task, and check the result before relying on it."),
    terms: "وكيل وكلاء شرح كود ذكاء اصطناعي GLM Laguna Qwen MiniMax prompt AI agent",
    sections: [
      part("ask-clearly", l("ادّي المساعد مهمة صغيرة وواضحة", "Give it a small, specific task"),
        l("من «المساعد الذكي»، اختار الوكيل واكتب المطلوب. مثلًا: «اشرح لي ليه الدالة دي بترجع قيمة غلط، واقترح اختبارين». شارك أقل جزء كود يكفي للمشكلة، من غير مفاتيح خاصة أو بيانات مستخدمين.", "Choose an agent in AI assistant and describe the task. For example: “Explain why this function returns the wrong value and suggest two tests.” Share only the code needed for the issue, without private keys or user data."),
        {to:"ai",label:l("افتح المساعد الذكي","Open AI assistant")}),
      part("review-output", l("اختبر الاقتراح قبل ما تنشره", "Test the suggestion before you publish"),
        l("راجع التعديلات بنفسك وجرّبها في نسخة اختبار، خصوصًا لو الكود بيغيّر تسجيل الدخول أو صلاحيات الحساب. لو فتحت مقال من زر المشاركة مع وكيل، الرسالة بتظهر كمسودة تقدر تعدّلها قبل الإرسال.", "Review and test changes in a test copy, especially if they affect sign-in or permissions. If you share a help article with an agent, the message opens as a draft you can edit before sending.")),
    ],
  },
];
