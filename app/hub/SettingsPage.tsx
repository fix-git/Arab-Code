"use client";
import { withStatus } from "../../lib/error-status";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowRight, Bell, ChevronLeft, ChevronRight, CodeXml, Eye, Globe2, LockKeyhole, LogOut, Monitor, Plug, ShieldCheck, UserRound } from "lucide-react";
import Link from "next/link";
import { forgetChats, usePreferences } from "../Preferences";
import { useEditorPreferences } from "./EditorPreferences";
import { defaultMemberSettings, type CommentPolicy, type FollowingVisibility, type MemberSettings } from "../../lib/member-settings";
import AccountSecuritySettings from "./AccountSecuritySettings";
import OAuthApps from "./OAuthApps";
import oauthStyles from "../oauth-provider.module.css";
import { Avatar } from "./Profile";
import type { Identity } from "../../lib/hub";
import { useText } from "./Components";
import "./settings.css";

type Section = "editor" | "notifications" | "privacy" | "security" | "oauth-apps";
type Account = { email: string; provider: string; verified: boolean; oauthApps?: boolean };
type Localizer = (ar: string, en: string) => string;
const groups = (t: Localizer) => [
  { id: "editor", icon: CodeXml, name: t("المحرّر والمعاينة", "Editor & preview"), sub: t("عرض الكود وطريقة فتح المشاريع", "Code display and how projects open") },
  { id: "notifications", icon: Bell, name: t("الإشعارات", "Notifications"), sub: t("الردود والإعجابات والمتابعات", "Replies, likes and follows") },
  { id: "privacy", icon: Eye, name: t("الخصوصية", "Privacy"), sub: t("المتابعة والمسودات والتعليقات", "Following, drafts and comments") },
  { id: "security", icon: ShieldCheck, name: t("الحساب والأمان", "Account & security"), sub: t("كلمة السر والجلسات المسجّلة", "Password and active sessions") },
  { id: "oauth-apps", icon: Plug, name: t("تطبيقات OAuth", "OAuth Apps"), sub: t("سجّل تطبيقاتك وراجع التطبيقات المصرّح لها", "Register your apps and manage authorized access") },
] as const;

function ModePreview({ mode }: { mode: "system" | "light" | "dark" }) {
  return <span className="ac-theme-sample" data-mode={mode} aria-hidden="true">
    <span className="ac-theme-window">
      <i /><i /><i />
      <span className="ac-theme-content"><b /><b /><b /></span>
    </span>
  </span>;
}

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

export function SettingsPage({ name, account, me }: { name: string; account: Account; me: Identity }) {
  const { t, path, en } = useText();
  const { theme, setTheme, setLanguage } = usePreferences();
  const editor = useEditorPreferences();
  const [section, select] = useState<Section | null>(null);
  const [saved, setSaved] = useState<MemberSettings | null>(null);
  const [pending, setPending] = useState<Partial<MemberSettings>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [failure,setFailure] = useState<unknown>();
  const [status, setStatus] = useState<"error" | "saved" | "logout" | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const overviewHeading = useRef<HTMLHeadingElement>(null);
  const oauthAvailable = !!account.oauthApps;
  const controls = groups(t).filter(group => oauthAvailable || group.id !== "oauth-apps");
  const current = controls.find(s => s.id === section);
  const Arrow = en ? ChevronRight : ChevronLeft;
  useEffect(() => {
    const sync = () => {
      const value = window.location.hash.slice(1);
      select((["editor", "notifications", "privacy", "security"].includes(value) || (oauthAvailable && value === "oauth-apps")) ? value as Section : null);
    };
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, [oauthAvailable]);

  function openSection(id: Section) {
    const location = new URL(window.location.href);
    location.hash = id;
    window.history.pushState({ ...window.history.state, arabSettingsSection: true }, "", location);
    select(id);
    window.scrollTo({ top: 0 });
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }));
  }

  function mainSettings() {
    if (window.history.state?.arabSettingsSection) {
      window.history.back();
      return;
    }
    const location = new URL(window.location.href);
    location.hash = "";
    window.history.replaceState(window.history.state, "", location);
    select(null);
    window.scrollTo({ top: 0 });
    requestAnimationFrame(() => overviewHeading.current?.focus({ preventScroll: true }));
  }

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setStatus(null);
    try {
      const r = await fetch("/api/settings/preferences", { cache: "no-store", signal });
      if (!r.ok) throw r.status;
      setSaved(await r.json() as MemberSettings);
    } catch (error) {
      if (!signal?.aborted) {setFailure(error);setStatus("error");}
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
      if (!r.ok) throw r.status;
      setSaved(await r.json() as MemberSettings);
      setPending({});
      setStatus("saved");
      // The current page and its navigation get notification counts from the server.
      window.dispatchEvent(new Event("arab-member-settings"));
    } catch (error) {
      setFailure(error);setStatus("error");
    } finally {
      setBusy(false);
    }
  }
  async function logout() {
    try {
      const r = await fetch("/api/auth/logout", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
      });
      if (!r.ok) throw r.status;
      forgetChats();
      location.replace(path(""));
    } catch (error) {
      setFailure(error);setStatus("logout");
    }
  }

  const member = { ...(saved ?? defaultMemberSettings), ...pending };
  const language = en ? "en" : "ar";
  const detail = (() => {
    if (section === "oauth-apps") return account.verified
      ? <div className={`${oauthStyles.card} ${oauthStyles.embedded}`}><OAuthApps en={en} embedded /></div>
      : <p className="ac-pref-note" role="status">{t("يلزم حساب ببريد موثّق لإدارة تطبيقات OAuth.", "Verify your email to manage OAuth apps.")}</p>;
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
        <small>{account.provider === "email" ? t("البريد الإلكتروني", "Email") : account.provider === "google" ? "Google" : account.provider === "discord" ? "Discord" : account.provider === "vanitasx" ? "VanitasX" : "GitHub"}
          {" · "}{account.verified ? t("موثّق", "Verified") : t("غير موثّق", "Not verified")}</small>
      </div>
      <AccountSecuritySettings provider={account.provider} />
      <div className="ac-pref-footer"><button type="button" className="ac-soft" onClick={logout}><LogOut size={18} /> {t("تسجيل الخروج من الجهاز ده", "Sign out on this device")}</button>
      {status === "logout" && <small role="alert">{withStatus(failure,t("تعذّر تسجيل الخروج.", "Sign out failed."))}</small>}</div>
    </>;
    if (!saved && section === "notifications") return <p className="ac-pref-note" role="status">
      {loading ? t("جارٍ تحميل الإعدادات…", "Loading settings…") : withStatus(failure,t("ما قدرناش نحمّل الإعدادات.", "Could not load settings."))}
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
          </Row> : <p className="ac-pref-note" role="status">{loading ? t("جارٍ التحميل…", "Loading…") : withStatus(failure,t("تعذّر تحميل إعدادات الخصوصية.", "Privacy settings couldn’t load."))} {!loading && <button type="button" onClick={() => void load()}>{t("جرّب تاني", "Try again")}</button>}</p>}
          {saved && <Row title={t("مين يقدر يشوف اللي بتتابعهم؟", "Who can see your following list?")}
            hint={t("ده بيخص القائمة بس. عدد الحسابات اللي بتتابعها يفضل ظاهر.", "This controls the list. The following count stays visible.")}>
            <select value={member.followingVisibility} disabled={busy}
              onChange={e => update("followingVisibility", e.currentTarget.value as FollowingVisibility)}>
              <option value="everyone">{t("الجميع", "Everyone")}</option>
              <option value="only_me">{t("أنا فقط", "Only me")}</option>
            </select>
          </Row>}
          <Link className="ac-pref-textlink" href={path("privacy")}><LockKeyhole size={16} />{t("سياسة الخصوصية", "Privacy policy")}</Link>
        </>}
      </div>
      {saved && <div className="ac-pref-footer">
        <button className="ac-btn" type="button" onClick={() => void save()} disabled={busy || !Object.keys(pending).length}>
          {busy ? t("جارٍ الحفظ…", "Saving…") : t("حفظ التغييرات", "Save changes")}
        </button>
        <small role="status">{status === "error" ? withStatus(failure,t("الحفظ ما تمّش. جرّب تاني.", "Could not save. Try again.")) :
          status === "saved" ? t("اتحفظت الإعدادات.", "Settings saved.") : t("محفوظة على حسابك.", "Saved to your account.")}</small>
      </div>}
    </>;
  })();

  const labels = { system: t("الجهاز", "System"), light: t("فاتح", "Light"), dark: t("داكن", "Dark") };
  const modeList = ["system", "light", "dark"] as const;
  const privacyLabel = member.commentPolicy === "followers" ? t("المتابعون فقط", "Followers only") :
    member.commentPolicy === "only_me" ? t("أنا فقط", "Only me") : t("كل الأعضاء", "All members");
  const currentSetting: Record<Section, string | null> = {
    security: null, "oauth-apps": null, editor: `${editor.fontSize} px`,
    notifications: saved && member.muteAgents ? t("الوكلاء مكتومون", "Agents muted") : null,
    privacy: saved ? privacyLabel : null,
  };
  function listItem(id: Section) {
    const entry = controls.find(s => s.id === id)!;
    const Icon = entry.icon;
    if(id==="oauth-apps")return <Link href={path("settings/oauth-apps")} className="ac-prefs-route">
      <span className="ac-prefs-route-icon"><Icon size={20}/></span>
      <span className="ac-prefs-route-name"><strong>{entry.name}</strong><small>{entry.sub}</small></span>
      <span className="ac-prefs-route-meta"><Arrow size={15}/></span>
    </Link>;
    return <button type="button" className="ac-prefs-route" key={id} onClick={() => openSection(id)}>
      <span className="ac-prefs-route-icon"><Icon size={20} /></span>
      <span className="ac-prefs-route-name"><strong>{entry.name}</strong><small>{entry.sub}</small></span>
      <span className="ac-prefs-route-meta">{currentSetting[id] && <small dir={id === "editor" ? "ltr" : undefined}>{currentSetting[id]}</small>}<Arrow size={15} /></span>
    </button>;
  }

  if (current) return <div className="ac-prefs-screen">
    <div className="ac-prefs-section-top">
      <button type="button" className="ac-soft" onClick={mainSettings}>
        {en ? <ArrowLeft size={17} /> : <ArrowRight size={17} />} {t("كل الإعدادات", "All settings")}
      </button>
      <div>
        <h2 ref={heading} tabIndex={-1}>{current.name}</h2>
        <p className="ac-prefs-section-note">{current.sub}</p>
      </div>
    </div>
    <div className="ac-prefs-detail">{detail}</div>
  </div>;

  return <div className="ac-prefs-screen">
    <div className="ac-prefs-overview">
      <div className="ac-prefs-account">
        <Avatar person={{ ...me, displayName: me.displayName || name }} />
        <div><strong dir="auto">{me.displayName || name}</strong><small><bdi>{account.email}</bdi></small></div>
        <span>{account.verified ? t("بريد موثّق", "Verified email") : t("بريد غير موثّق", "Email unverified")}</span>
      </div>

      <section aria-labelledby="ac-pref-account-group">
        <h2 id="ac-pref-account-group" ref={overviewHeading} tabIndex={-1}>{t("الحساب", "Account")}</h2>
        <div className="ac-prefs-group">
          <Link href={path("edit-profile")} className="ac-prefs-route">
            <span className="ac-prefs-route-icon"><UserRound size={20} /></span>
            <span className="ac-prefs-route-name"><strong>{t("تعديل الملف الشخصي", "Edit public profile")}</strong><small>{t("اسمك وصورك ومعلوماتك العامة", "Your public name, photos and information")}</small></span>
            <span className="ac-prefs-route-meta"><Arrow size={15} /></span>
          </Link>
          {listItem("security")}
        </div>
      </section>

      {oauthAvailable && <section aria-labelledby="ac-pref-developers-group">
        <h2 id="ac-pref-developers-group">{t("للمطورين", "For developers")}</h2>
        <div className="ac-prefs-group">{listItem("oauth-apps")}</div>
      </section>}

      <section aria-labelledby="ac-pref-appearance-group">
        <h2 id="ac-pref-appearance-group">{t("المظهر واللغة", "Appearance & language")}</h2>
        <div className="ac-prefs-group">
          <fieldset className="ac-theme-options">
            <legend>{t("مظهر الموقع", "Site theme")}</legend>
            <div className="ac-theme-grid">
              {modeList.map(mode => <label key={mode} className="ac-theme-option">
                <input type="radio" name="theme" value={mode} checked={theme === mode} onChange={() => setTheme(mode)} />
                <ModePreview mode={mode} />
                <span>{labels[mode]}</span>
              </label>)}
            </div>
          </fieldset>
          <label className="ac-prefs-route ac-prefs-language">
            <span className="ac-prefs-route-icon"><Globe2 size={20} /></span>
            <span className="ac-prefs-route-name"><strong>{t("لغة الواجهة", "Interface language")}</strong></span>
            <select value={language} onChange={e => setLanguage(e.currentTarget.value === "en" ? "en" : "ar")}>
              <option value="ar">العربية</option><option value="en">English</option>
            </select>
          </label>
        </div>
      </section>

      <section aria-labelledby="ac-pref-platform-group">
        <h2 id="ac-pref-platform-group">{t("استخدام المنصّة", "Platform preferences")}</h2>
        <div className="ac-prefs-group">{listItem("editor")}{listItem("notifications")}{listItem("privacy")}</div>
      </section>
    </div>
  </div>;
}
