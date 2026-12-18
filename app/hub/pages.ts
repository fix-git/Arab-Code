export const pages = [
  ["home", "الرئيسية", "Home"],
  ["explore", "استكشف", "Explore"],
  ["community", "المجتمع", "Community"],
  ["workspace", "مساحة العمل", "Workspace"],
  ["saved", "المحفوظات", "Saved"],
  ["marketplace", "المتجر", "Marketplace"],
  ["ai", "المساعد الذكي", "AI assistant"],
  ["notifications", "الإشعارات", "Notifications"],
  ["u", "الملف الشخصي", "Profile"],
  ["settings", "الإعدادات", "Settings"],
  ["pricing", "الاشتراكات", "Plans"],
  ["create", "إنشاء جديد", "Create"],
  ["studio", "استوديو الكود", "Code studio"],
  ["work", "تفاصيل العمل", "Work details"],
  ["edit-profile", "تعديل الملف الشخصي", "Edit profile"],
  ["developers", "دليل المطوّرين", "Developer directory"],
  ["admin", "إدارة المستخدمين", "Manage users"],
] as const;
export type Run = (
  payload: Record<string, unknown>,
  refresh?: boolean,
) => Promise<{
  id?: string;
  updated?: number;
  pending?: boolean;
  stamp?: number;
  handle?: string;
  error?: "comments_restricted";
} | null>;
