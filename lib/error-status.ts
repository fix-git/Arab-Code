// Treat codes as data. Never print an exception, digest or remote error body.
export function isFailureStatus(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 400 && value <= 599;
}

export function failureStatus(reason: unknown, fallback = 500) {
  if (isFailureStatus(reason)) return reason;
  if (reason && typeof reason === "object" && "status" in reason && isFailureStatus(reason.status))
    return reason.status;
  if (reason instanceof Error && reason.name === "TimeoutError") return 504;
  return fallback;
}

export function withStatus(status: unknown, message: string) {
  return isFailureStatus(status) ? `\u2066${status}\u2069 · ${message}` : message;
}

type Copy = [string, string, string, string];
const messages: Record<number, Copy> = {
  400: [
    "الطلب غير صالح",
    "راجع الرابط أو البيانات وحاول مرة تانية.",
    "Invalid request",
    "Check the link or your input and try again.",
  ],
  401: [
    "سجّل الدخول من جديد",
    "محتاجين نتأكد من حسابك عشان تكمّل.",
    "Sign in again",
    "Please sign in to continue.",
  ],
  403: [
    "الوصول غير مسموح",
    "اتأكد إنك داخل بالحساب اللي عنده صلاحية الوصول.",
    "Access denied",
    "Check that you’re using an account with access.",
  ],
  404: [
    "الصفحة مش موجودة",
    "راجع الرابط أو ارجع للرئيسية وابدأ من هناك.",
    "Page not found",
    "Check the address or start again from the home page.",
  ],
  405: [
    "العملية مش متاحة",
    "افتح الصفحة من عرب كود وحاول من هناك.",
    "Method not allowed",
    "Open the page in Arab Code and try from there.",
  ],
  408: [
    "انتهت مهلة الطلب",
    "راجع اتصالك وحاول تاني.",
    "Request timed out",
    "Check your connection and try again.",
  ],
  409: [
    "البيانات اتغيّرت",
    "احتفظ بتعديلاتك وراجع أحدث نسخة قبل ما تكمّل.",
    "Conflicting changes",
    "Save your edits and check the latest version before continuing.",
  ],
  410: [
    "الرابط لم يعد متاحًا",
    "اطلب رابط جديد أو ارجع للرئيسية.",
    "Link no longer available",
    "Request a new link or go home.",
  ],
  413: [
    "الحجم أكبر من المسموح",
    "قلّل حجم الملف أو البيانات وحاول تاني.",
    "Request too large",
    "Reduce the file or request size and try again.",
  ],
  414: ["الرابط طويل جدًا", "افتح الصفحة من رابط أقصر.", "Address too long", "Try a shorter link."],
  415: [
    "نوع الملف غير مدعوم",
    "اختار صيغة مدعومة وحاول تاني.",
    "Unsupported format",
    "Choose a supported file format and try again.",
  ],
  422: [
    "راجع البيانات",
    "بعض القيم غير مقبولة. عدّلها وحاول تاني.",
    "Check your input",
    "Correct the invalid values and try again.",
  ],
  429: [
    "طلبات كتير في وقت قصير",
    "استنى شوية قبل ما تحاول تاني.",
    "Too many requests",
    "Wait a little before trying again.",
  ],
  431: [
    "بيانات الطلب كبيرة جدًا",
    "جرّب فتح الصفحة في نافذة خاصة.",
    "Request headers too large",
    "Try opening the page in a private window.",
  ],
  500: [
    "حدث خطأ غير متوقع",
    "تعذّر عرض الصفحة. جرّب تحميلها من جديد.",
    "Something went wrong",
    "We couldn’t display this page. Try loading it again.",
  ],
  502: [
    "ردّ الخدمة غير صالح",
    "تعذّر استلام رد سليم. جرّب بعد شوية.",
    "Bad gateway",
    "The service returned an invalid response. Try again shortly.",
  ],
  503: [
    "الخدمة غير متاحة مؤقتًا",
    "تعذّر تحميل البيانات حاليًا. جرّب بعد شوية.",
    "Service temporarily unavailable",
    "We couldn’t load the data. Please try again shortly.",
  ],
  504: [
    "الخدمة اتأخرت في الرد",
    "انتهت مهلة الانتظار. جرّب تاني بعد شوية.",
    "Gateway timeout",
    "The service took too long to respond. Try again shortly.",
  ],
};

export function statusCopy(status: number, en: boolean) {
  const copy =
    messages[status] ??
    (status >= 500
      ? messages[500]
      : [
          "تعذّر إكمال الطلب",
          "راجع الطلب وحاول مرة تانية.",
          "Request failed",
          "Check the request and try again.",
        ]);
  return { title: copy[en ? 2 : 0], hint: copy[en ? 3 : 1] };
}
