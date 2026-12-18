import { useState } from "react";
import { Check, Crown, SunMoon, Globe, LogOut, CodeXml } from "lucide-react";
import Link from "next/link";
import { usePreferences, forgetChats } from "../Preferences";
import type { Snapshot } from "../../lib/hub";
import type { Run } from "./pages";
import { useText } from "./Components";
export function SettingsPage({
  name,
  account,
  me,
  run,
}: {
  name: string;
  account: { email: string; provider: string; verified: boolean };
  me: Snapshot["me"];
  run: Run;
}) {
  const { t, path } = useText(),
    { toggleTheme, toggleLanguage } = usePreferences();
  const [handle, H] = useState(me.handle),
    [bio, B] = useState(me.bio),
    [status, S] = useState("");
  async function logout() {
    try {
      const r = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (r.ok) {
        forgetChats();
        location.replace(path(""));
        return;
      }
    } catch {}
    S(t("تعذّر تسجيل الخروج", "Sign out failed"));
  }
  return (
    <div className="ac-columns">
      <form
        className="ac-box ac-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          S("");
          const r = await run({ type: "profile", handle, bio });
          if (r?.handle) {
            H(r.handle);
            S(t("تم حفظ الملف", "Profile saved"));
          }
        }}
      >
        <h2>{t("الملف العام", "Public profile")}</h2>
        <label>
          {t("اسم المستخدم", "Handle")}
          <input
            dir="ltr"
            value={handle}
            pattern="[a-zA-Z][a-zA-Z0-9_\-]{2,23}"
            required
            maxLength={24}
            onChange={(e) => H(e.target.value.toLowerCase())}
          />
          <small>
            {t(
              "٣ إلى ٢٤ حرفًا. ابدأ بحرف إنجليزي، ويمكنك استخدام أرقام وشرطة وشرطة سفلية. تغيير الاسم يغيّر رابطك.",
              "3–24 characters. Start with a letter, then use letters, digits, hyphens or underscores. Changing it changes your link.",
            )}
          </small>
        </label>
        <label>
          {t("نبذة عنك", "Bio")}
          <textarea
            dir="auto"
            rows={4}
            maxLength={180}
            value={bio}
            onChange={(e) => B(e.target.value)}
          />
        </label>
        <div className="ac-row ac-wrap">
          <button className="ac-btn">
            {t("حفظ التعديلات", "Save changes")}
          </button>
          <Link href={path("u/" + me.handle)}>
            {t("زيارة الملف", "View profile")}
          </Link>
        </div>
        <small role="status">{status}</small>
      </form>
      <div className="ac-stack">
        <div className="ac-box ac-stack">
          <h2>{t("الحساب والأمان", "Account & security")}</h2>
          <strong dir="auto">{name}</strong>
          <bdi>{account.email}</bdi>
          <p>
            {account.provider} ·{" "}
            {account.verified
              ? t("موثّق", "Verified")
              : t("البريد غير موثّق", "Email not verified")}
          </p>
          <small>
            {t(
              "بيانات الدخول دي خاصة بيك.",
              "These sign-in details are private.",
            )}
          </small>
          <button className="ac-soft" onClick={logout}>
            <LogOut />
            {t("تسجيل الخروج", "Sign out")}
          </button>
        </div>
        <div className="ac-box ac-stack">
          <h2>{t("التفضيلات", "Preferences")}</h2>
          <button onClick={toggleTheme}>
            <SunMoon />
            {t("تبديل المظهر", "Switch theme")}
          </button>
          <button onClick={toggleLanguage}>
            <Globe />
            {t("English", "العربية")}
          </button>
          <Link href={path("privacy")}>
            {t("سياسة الخصوصية", "Privacy policy")}
          </Link>
        </div>
      </div>
    </div>
  );
}
export function Plans() {
  const { path, t } = useText();
  return (
    <div className="ac-plans">
      {[false, true].map((paid) => (
        <div key={String(paid)} className="ac-box ac-stack">
          <span className="ac-badge">{paid ? <Crown /> : <CodeXml />}</span>
          <h2>{paid ? t("اشتراك مدفوع", "Paid plan") : t("مجاني", "Free")}</h2>
          <p>
            {paid
              ? t(
                  "هنعلن تفاصيل الباقة والسعر قبل فتح الاشتراكات.",
                  "Features and pricing will be announced before subscriptions open.",
                )
              : t("باقتك الحالية", "Your current plan")}
          </p>
          {!paid &&
            [
              t("نشر المشاريع وحفظ المسودات", "Publish and save drafts"),
              t("التفاعل مع المجتمع", "Community access"),
              t("المساعد الذكي", "AI assistant"),
            ].map((s) => (
              <div key={s} className="ac-row">
                <Check />
                {s}
              </div>
            ))}
          {paid ? (
            <span className="ac-tag">{t("قريبًا", "Coming soon")}</span>
          ) : (
            <Link href={path("create")} className="ac-btn">
              {t("ابدأ مشروعًا", "Start a project")}
            </Link>
          )}
        </div>
      ))}
    </div>
  );
}
