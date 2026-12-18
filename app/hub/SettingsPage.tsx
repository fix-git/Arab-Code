"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Bell, ChevronLeft, ChevronRight, CodeXml, Eye, LockKeyhole, LogOut, Monitor, Settings2, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { forgetChats, usePreferences } from "../Preferences";
import { useEditorPreferences } from "./EditorPreferences";
import { defaultMemberSettings, type CommentPolicy, type MemberSettings } from "../../lib/member-settings";
import AccountSecuritySettings from "./AccountSecuritySettings";
import { useText } from "./Components";
import "./settings.css";

type Section = "appearance" | "editor" | "notifications" | "privacy" | "security";
type Account = { email: string; provider: string; verified: boolean };
type Localizer = (ar: string, en: string) => string;
const groups = (t: Localizer) => [
  { id: "appearance", icon: Monitor, name: t("المظهر واللغة", "Appearance & language"), sub: t("ألوان الموقع ولغة الواجهة", "Theme and interface language"), tone: "blue" },
  { id: "editor", icon: CodeXml, name: t("المحرّر والمعاينة", "Editor & preview"), sub: t("عرض الكود وطريقة فتح المشاريع", "Code display and how projects open"), tone: "violet" },
  { id: "notifications", icon: Bell, name: t("الإشعارات", "Notifications"), sub: t("التفاعلات اللي تحب توصلك", "Which interactions show up"), tone: "amber" },
  { id: "privacy", icon: Eye, name: t("الخصوصية", "Privacy"), sub: t("خصوصية الأعمال ومَن يقدر يعلّق", "Drafts and who can comment"), tone: "green" },
  { id: "security", icon: ShieldCheck, name: t("الحساب والأمان", "Account & security"), sub: t("بيانات الدخول والجلسات النشطة", "Sign-in details and active sessions"), tone: "rose" },
] as const;

function Row({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return <label className="ac-pref-row">
    <span><strong>{title}</strong>{hint && <small>{hint}</small>}</span>
    {children}
  </label>;
}

function Toggle({ checked, change, disabled }: { checked: boolean; change: (v: boolean) => void; disabled?: boolean }) {
  return <input className="ac-pref-toggle" type="checkbox" role="switch" checked={checked}
    disabled={disabled} onChange={e => change(e.currentTarget.checked)} />;
}

export function SettingsPage({ name, account }: { name: string; account: Account }) {
  const { t, path, en } = useText();
  const { theme, setTheme, setLanguage } = usePreferences();
  const editor = useEditorPreferences();
  const [section, select] = useState<Section>("appearance");
  const [open, show] = useState(false);
  const [saved, setSaved] = useState<MemberSettings | null>(null);
  const [pending, setPending] = useState<Partial<MemberSettings>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<"error" | "saved" | "logout" | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const controls = groups(t);
  const current = controls.find(s => s.id === section)!;

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setStatus(null);
    try {
      const r = await fetch("/api/settings/preferences", { cache: "no-store", signal });
      if (!r.ok) throw Error();
      setSaved(await r.json() as MemberSettings);
    } catch {
      if (!signal?.aborted) setStatus("error");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  function update<K extends keyof MemberSettings>(key: K, value: MemberSettings[K]) {
    setStatus(null);
    setPending(old => {
      const next = { ...old };
      if (saved?.[key] === value) delete next[key];
      else next[key] = value;
      return next;
    });
  }
  async function save() {
    if (!saved || busy || !Object.keys(pending).length) return;
    setBusy(true);
    setStatus(null);
    try {
      const r = await fetch("/api/settings/preferences", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pending),
      });
      if (!r.ok) throw Error();
      setSaved(await r.json() as MemberSettings);
      setPending({});
      setStatus("saved");
      // The current page and its navigation get notification counts from the server.
      window.dispatchEvent(new Event("arab-member-settings"));
    } catch {
      setStatus("error");
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    try {
      const r = await fetch("/api/auth/logout", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
      });
      if (!r.ok) throw Error();
      forgetChats();
      location.replace(path(""));
    } catch {
      setStatus("logout");
    }
  }

  const member = { ...(saved ?? defaultMemberSettings), ...pending };
  const language = en ? "en" : "ar";
  const draftStatus = editor.draftsFirst ? t("مسودة أولًا", "Draft first") : t("خيارات النشر العادية", "Standard publish controls");
  const detail = (() => {
    if (section === "appearance") return <div className="ac-pref-list">
      <Row title={t("مظهر الموقع", "Site theme")} hint={t("حسب الجهاز بيتغيّر تلقائيًا مع مظهر موبايلك.", "System follows your device appearance automatically.")}>
        <select value={theme} onChange={e => setTheme(e.currentTarget.value as typeof theme)}>
          <option value="system">{t("حسب الجهاز", "System")}</option>
          <option value="light">{t("فاتح", "Light")}</option>
          <option value="dark">{t("داكن", "Dark")}</option>
        </select>
      </Row>
      <Row title={t("لغة الواجهة", "Interface language")} hint={t("لغة القوائم والأزرار، مش لغة المنشورات.", "Changes menus and controls, not posts.")}>
        <select value={language} onChange={e => setLanguage(e.currentTarget.value === "en" ? "en" : "ar")}>
          <option value="ar">العربية</option><option value="en">English</option>
        </select>
      </Row>
    </div>;
    if (section === "editor") return <div className="ac-pref-list">
      <Row title={t("حجم خط الكود", "Code font size")}>
        <select value={editor.fontSize} onChange={e => editor.setPreference("fontSize", Number(e.currentTarget.value) as typeof editor.fontSize)}>
          {[12, 14, 16, 18].map(size => <option key={size} value={size}>{size} px</option>)}
        </select>
      </Row>
      <Row title={t("التفاف السطور الطويلة", "Wrap long lines")} hint={t("خلّي الكود ظاهر من غير سحب يمين وشمال.", "Keep long code visible without horizontal scrolling.")}>
        <Toggle checked={editor.wrapLines} change={v => editor.setPreference("wrapLines", v)} />
      </Row>
      <Row title={t("عند فتح مشروع", "When opening a project")} hint={t("المعاينة الثابتة لا تشغّل السكربتات تلقائيًا.", "Static previews never run scripts automatically.")}>
        <select value={editor.defaultWorkTab} onChange={e => editor.setPreference("defaultWorkTab", e.currentTarget.value === "code" ? "code" : "preview")}>
          <option value="preview">{t("المعاينة أولًا", "Preview first")}</option><option value="code">{t("الكود أولًا", "Code first")}</option>
        </select>
      </Row>
      <p className="ac-pref-note">{t("تفضيلات المحرّر تتحفظ على الجهاز ده.", "Editor preferences are saved on this device.")}</p>
    </div>;
    if (section === "security") return <>
      <div className="ac-pref-identity"><strong dir="auto">{name}</strong><bdi>{account.email}</bdi>
        <small>{account.provider === "email" ? t("البريد الإلكتروني", "Email") : account.provider === "google" ? "Google" : "GitHub"}
          {" · "}{account.verified ? t("موثّق", "Verified") : t("غير موثّق", "Not verified")}</small>
      </div>
      <AccountSecuritySettings provider={account.provider} />
      <div className="ac-pref-footer"><button type="button" className="ac-soft" onClick={logout}><LogOut size={18} /> {t("تسجيل الخروج من الجهاز ده", "Sign out on this device")}</button>
      {status === "logout" && <small role="alert">{t("تعذّر تسجيل الخروج.", "Sign out failed.")}</small>}</div>
    </>;
    if (!saved && section === "notifications") return <p className="ac-pref-note" role="status">
      {loading ? t("جارٍ تحميل الإعدادات…", "Loading settings…") : t("ما قدرناش نحمّل الإعدادات.", "Could not load settings.")}
      {!loading && <button type="button" onClick={() => void load()}>{t("جرّب تاني", "Try again")}</button>}
    </p>;
    return <>
      <div className="ac-pref-list">
        {section === "notifications" ? <>
          <Row title={t("التعليقات والردود", "Comments and replies")} hint={t("الرد على تعليقك أو التعليق على عمل من أعمالك.", "Replies to you and comments on your work.")}>
            <Toggle checked={member.notifyReplies} disabled={busy} change={v => update("notifyReplies", v)} />
          </Row>
          <Row title={t("الإعجابات", "Likes")}><Toggle checked={member.notifyLikes} disabled={busy} change={v => update("notifyLikes", v)} /></Row>
          <Row title={t("المتابعات الجديدة", "New followers")}><Toggle checked={member.notifyFollows} disabled={busy} change={v => update("notifyFollows", v)} /></Row>
          <Row title={t("كتم إشعارات الوكلاء", "Mute agent notifications")} hint={t("الوكلاء لسه يقدروا يتفاعلوا. إشعاراتهم بس مش هتظهر لك.", "Agents can still interact; you just won’t be notified.")}>
            <Toggle checked={member.muteAgents} disabled={busy} change={v => update("muteAgents", v)} />
          </Row>
        </> : <>
          <Row title={t("الأعمال الجديدة تبدأ كمسودة", "Start new work as a draft")} hint={t("المسودات مش ظاهرة للناس. النشر دايمًا بقرار منك.", "Drafts aren’t public. Publishing always requires your decision.")}>
            <Toggle checked={editor.draftsFirst} change={v => editor.setPreference("draftsFirst", v)} />
          </Row>
          {saved ? <Row title={t("مين يقدر يعلّق على أعمالك؟", "Who can comment on your work?")} hint={t("يسري على الأعمال الحالية والجديدة؛ التعليقات القديمة لا تُحذف.", "Applies to existing and new work. It doesn’t delete old comments.")}>
            <select value={member.commentPolicy} disabled={busy} onChange={e => update("commentPolicy", e.currentTarget.value as CommentPolicy)}>
              <option value="everyone">{t("كل الأعضاء", "All members")}</option>
              <option value="followers">{t("المتابعون فقط", "Followers only")}</option>
              <option value="only_me">{t("أنا فقط", "Only me")}</option>
            </select>
          </Row> : <p className="ac-pref-note" role="status">{loading ? t("جارٍ التحميل…", "Loading…") : t("تعذّر تحميل خصوصية التعليقات.", "Comment privacy couldn’t load.")} {!loading && <button type="button" onClick={() => void load()}>{t("جرّب تاني", "Try again")}</button>}</p>}
          <Link className="ac-pref-textlink" href={path("privacy")}><LockKeyhole size={16} />{t("سياسة الخصوصية", "Privacy policy")}</Link>
        </>}
      </div>
      {saved && <div className="ac-pref-footer">
        <button className="ac-btn" type="button" onClick={() => void save()} disabled={busy || !Object.keys(pending).length}>
          {busy ? t("جارٍ الحفظ…", "Saving…") : t("حفظ التغييرات", "Save changes")}
        </button>
        <small role="status">{status === "error" ? t("الحفظ ما تمّش. جرّب تاني.", "Could not save. Try again.") :
          status === "saved" ? t("اتحفظت الإعدادات.", "Settings saved.") : t("محفوظة على حسابك.", "Saved to your account.")}</small>
      </div>}
    </>;
  })();

  return <div className="ac-pref-layout" data-open={open}>
    <aside className="ac-pref-index">
      <div className="ac-pref-intro"><Settings2 size={22} /><p>{t("خصّص استخدامك لعرب كود.", "Make Arab Code work the way you prefer.")}</p></div>
      <nav aria-label={t("أقسام الإعدادات", "Settings sections")}>
        {controls.map(entry => {
          const Icon = entry.icon;
          const Arrow = en ? ChevronRight : ChevronLeft;
          return <button type="button" key={entry.id} aria-current={section === entry.id ? "true" : undefined}
            onClick={() => { select(entry.id); show(true); requestAnimationFrame(() => heading.current?.focus()); }}>
            <span className="ac-pref-icon" data-tone={entry.tone}><Icon size={19} /></span>
            <span><strong>{entry.name}</strong><small>{entry.id === "privacy" ? draftStatus : entry.sub}</small></span>
            <Arrow size={17} />
          </button>;
        })}
      </nav>
      <Link className="ac-pref-textlink" href={path("edit-profile")}>{t("تعديل الملف الشخصي", "Edit public profile")}</Link>
    </aside>
    <section className="ac-pref-detail" aria-labelledby="pref-section">
      <button type="button" className="ac-pref-back ac-soft" onClick={() => show(false)}>
        {en ? <ArrowLeft size={17} /> : <ArrowRight size={17} />} {t("كل الإعدادات", "All settings")}
      </button>
      <header><span className="ac-pref-icon" data-tone={current.tone}><current.icon size={21} /></span>
        <div><h2 id="pref-section" tabIndex={-1} ref={heading}>{current.name}</h2><p>{current.sub}</p></div>
      </header>
      {detail}
    </section>
  </div>;
}
