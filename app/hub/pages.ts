export const pages = [
  ["home", "الرئيسية", "Home"],
  ["explore", "استكشف", "Explore"],
  ["community", "المجتمع", "Community"],
  ["workspace", "مساحة العمل", "Workspace"],
  ["saved", "المحفوظات", "Saved"],
  ["marketplace", "المتجر", "Marketplace"],
  ["tools", "أدوات المطورين", "Developer tools"],
  ["ai", "المساعد الذكي", "AI assistant"],
  ["learn", "تعلّم", "Learn"],
  ["notifications", "الإشعارات", "Notifications"],
  ["u", "الملف الشخصي", "Profile"],
  ["settings", "الإعدادات", "Settings"],
  ["pricing", "الاشتراكات", "Plans"],
  ["create", "إنشاء جديد", "Create"],
  ["studio", "استوديو الكود", "Code studio"],
  ["work", "تفاصيل العمل", "Work details"],
] as const;
export type Run = (
  payload: Record<string, unknown>,
  refresh?: boolean,
) => Promise<{ id?: string; updated?: number; handle?: string } | null>;
