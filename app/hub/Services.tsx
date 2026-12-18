import { LinkEditor } from "./ProfileLinks";
import {
  normalizeLinks,
  siteLimit,
  type ProfileLinks,
} from "../../lib/profile-links";
import { PhotoEditor } from "./Profile";
import { Bio } from "./Bio";
import { useState } from "react";
import { Check, Crown, SunMoon, Globe, LogOut, CodeXml } from "lucide-react";
import Link from "next/link";
import { usePreferences, forgetChats } from "../Preferences";
import { maxBioLength, type Snapshot } from "../../lib/hub";
import type { Run } from "./pages";
import { useText } from "./Components";
export function EditProfilePage({
  me,
  run,
}: {
  me: Snapshot["me"];
  run: Run;
}) {
  const { t, path } = useText();
  const [handle, H] = useState(me.handle),
    [bio, B] = useState(me.bio),
    [displayName, D] = useState(me.displayName || ""),
    [links, setLinks] = useState<ProfileLinks>(
      me.links ?? { sites: [], social: [] },
    ),
    [preview, P] = useState(false),
    [saving, save] = useState(false),
    [status, S] = useState(""),
    [savedHandle, setSavedHandle] = useState("");
  return (
    <div className="ac-profile-editor">
      <form
        className="ac-box ac-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          S("");
          if (saving) return;
          let clean: ProfileLinks | undefined;
          const keepLegacyLinks =
            links.sites.length > siteLimit &&
            JSON.stringify(links) === JSON.stringify(me.links);
          try {
            if (!keepLegacyLinks) clean = normalizeLinks(links);
          } catch {
            S(
              t(
                links.sites.length > siteLimit
                  ? `قلّل روابط المواقع والمشاريع إلى ${siteLimit} قبل حفظ تغييرات الروابط.`
                  : "راجع أسماء الأزرار والروابط قبل الحفظ.",
                links.sites.length > siteLimit
                  ? `Reduce websites and projects to ${siteLimit} before saving link changes.`
                  : "Check the button labels and URLs before saving.",
              ),
            );
            return;
          }
          save(true);
          const r = await run({
            type: "profile",
            handle,
            bio,
            displayName,
            links: clean,
          });
          save(false);
          if (r?.handle) {
            H(r.handle);
            setSavedHandle(r.handle);
            S(t("تم حفظ الملف", "Profile saved"));
          }
        }}
      >
        <p className="ac-profile-note">
          {t(
            "البيانات دي بتظهر للي يزور ملفك الشخصي.",
            "These details appear to visitors on your public profile.",
          )}
        </p>
        <PhotoEditor me={me} />
        <label>
          {t("اسم العرض", "Display name")}
          <input
            dir="auto"
            maxLength={60}
            value={displayName}
            placeholder={t("اسمك كما يظهر للمجتمع", "Your public name")}
            onChange={(e) => D(e.target.value)}
          />
        </label>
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
        <div className="ac-between">
          <label htmlFor="ac-description">
            {t("نبذة عنك", "Bio")} · Markdown
          </label>
          <button
            type="button"
            className="ac-soft"
            aria-pressed={preview}
            onClick={() => P(!preview)}
          >
            {preview ? t("تحرير", "Edit") : t("معاينة", "Preview")}
          </button>
        </div>
        {preview ? (
          <div className="ac-bio-preview">
            <Bio text={bio || t("لم تكتب نبذة بعد.", "Your bio is empty.")} />
          </div>
        ) : (
          <textarea
            id="ac-description"
            rows={6}
            dir="auto"
            maxLength={maxBioLength}
            value={bio}
            onChange={(e) => B(e.target.value)}
            placeholder={t(
              "اكتب عن نفسك ومشاريعك…",
              "Tell us about yourself and your projects…",
            )}
          />
        )}
        <div className="ac-between">
          <small dir="ltr">
            **bold** · `code` · [link](#section) ·
            ![badge](https://img.shields.io/…)
          </small>
          <small dir="ltr">
            {bio.length}/{maxBioLength}
          </small>
        </div>
        <LinkEditor links={links} update={setLinks} />
        <div className="ac-row ac-wrap">
          <button disabled={saving} className="ac-btn">
            {t("حفظ التعديلات", "Save changes")}
          </button>
          <Link href={path("u/" + (savedHandle || me.handle))}>
            {t("زيارة الملف", "View profile")}
          </Link>
        </div>
        <small role="status">{status}</small>
      </form>
    </div>
  );
}
export function SettingsPage({
  name,
  account,
}: {
  name: string;
  account: { email: string; provider: string; verified: boolean };
}) {
  const { t, path } = useText();
  const { toggleTheme, toggleLanguage } = usePreferences();
  const [status, S] = useState("");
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
    <div className="ac-settings">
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
          <button type="button" className="ac-soft" onClick={logout}>
            <LogOut />
            {t("تسجيل الخروج", "Sign out")}
          </button>
          <small role="status">{status}</small>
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
