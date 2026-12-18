"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { ChartNoAxesColumn, Flag, Layers3, Mail, Search, ShieldCheck, UsersRound } from "lucide-react";
import { useText } from "./Components";
import { Byline } from "./Profile";
import type { AdminRole, AdminPerson as Person, AdminMutation as Change, Verification } from "../../lib/auth/admin";
import { AccountModeration, AdminContent, AdminOverview, AdminReports, readModeration, type ModerationAccount } from "./AdminModeration";
import { AdminMail } from "./AdminMail";
import "./admin-panel.css";

function errorMessage(status: number, en: boolean) {
  const messages = en
    ? { 400: "That request wasn't valid.", 403: "You don't have permission for this action.", 404: "This account could not be found.", 429: "Too many requests. Wait a moment and try again." }
    : { 400: "الطلب ده غير صالح.", 403: "معندكش صلاحية للإجراء ده.", 404: "الحساب ده مش موجود.", 429: "طلبات كتير في وقت قصير. استنى شوية وحاول تاني." };
  return messages[status as keyof typeof messages] ||
    (en ? "Something went wrong. Try again." : "حصلت مشكلة. حاول تاني.");
}

function AdminAccount({ person, actor, access, onChange }: { person: Person; actor: AdminRole; access?: ModerationAccount; onChange: (change: Change) => void }) {
  const { en, t, path } = useText();
  const [badge, setBadge] = useState<Verification>(person.verification);
  const [role, setRole] = useState<"member" | "moderator">(person.role === "moderator" ? "moderator" : "member");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean }>();
  const requestPending = useRef(false);
  const allowBadge = actor === "owner" || person.role === "member";
  const official = person.role === "official";
  const allowRole = !official && person.role !== "owner" && actor === "owner";
  const roleLabel = person.role === "owner" ? t("المالك", "Owner") :
    person.role === "moderator" ? t("مشرف", "Moderator") : official ? t("الصفحة الرسمية", "Official page") : t("عضو", "Member");

  async function save(change: Change) {
    if (requestPending.current || ("role" in change ? !allowRole : !allowBadge)) return;
    requestPending.current = true;
    setPending(true);
    setFeedback(undefined);
    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ handle: person.handle, ...change }),
      });
      if (!response.ok) {
        setFeedback({ text: errorMessage(response.status, en), error: true });
        return;
      }
      const data: { ok?: boolean } = await response.json();
      if (data.ok !== true) throw Error();
      onChange(change);
      setFeedback({ text: t("تم الحفظ.", "Saved.") });
    } catch {
      setFeedback({ text: errorMessage(0, en), error: true });
    } finally {
      requestPending.current = false;
      setPending(false);
    }
  }

  return (
    <li className="ac-box ac-admin-account" aria-busy={pending}>
      <div className="ac-admin-account-top">
        <Link href={path("u/" + person.handle)}>
          <Byline person={person} />
        </Link>
        <small className="ac-admin-pill">{roleLabel}</small>
      </div>
      {official && <p className="ac-admin-note">{t("دي صفحة المنصة، مش حساب تسجيل دخول.", "This is the platform’s page, not a sign-in account.")}</p>}
      {!allowBadge && !allowRole && (
        <p className="ac-admin-note">{t("صلاحيات حسابك لا تسمح بتعديل هذا الحساب.", "You can't edit this account.")}</p>
      )}
      {allowBadge && (
        <div className="ac-admin-control">
          <label>
            {t("شارة التوثيق", "Verification badge")}
            <select value={badge} disabled={pending} onChange={e => { setBadge(e.target.value as Verification); setFeedback(undefined); }}>
              <option value="none">{t("بلا شارة", "No badge")}</option>
              <option value="standard">{t("توثيق عادي", "Standard verification")}</option>
              <option value="pro">{t("توثيق احترافي", "Pro verification")}</option>
            </select>
          </label>
          <button className="ac-soft" type="button" disabled={pending || badge === person.verification}
            onClick={() => void save({ verification: badge })}>{t("حفظ الشارة", "Save badge")}</button>
        </div>
      )}
      {allowRole && (
        <div className="ac-admin-control">
          <label>
            {t("صلاحية الحساب", "Account role")}
            <select value={role} disabled={pending} onChange={e => { setRole(e.target.value as "member" | "moderator"); setFeedback(undefined); }}>
              <option value="member">{t("عضو", "Member")}</option>
              <option value="moderator">{t("مشرف", "Moderator")}</option>
            </select>
          </label>
          <button className="ac-soft" type="button" disabled={pending || role === person.role}
            onClick={() => void save({ role })}>{t("حفظ الصلاحية", "Save role")}</button>
        </div>
      )}
      {access && person.role === "member" && <AccountModeration account={access} />}
      {feedback && <p className={feedback.error ? "ac-admin-error" : "ac-admin-note"} role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
    </li>
  );
}

function AdminAccounts({ role }: { role: AdminRole }) {
  const { en, t } = useText();
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<{ role: AdminRole; people: Person[] }>();
  const [pending, setPending] = useState(false);
  const [access, setAccess] = useState<ModerationAccount[]>([]);
  const [accessError, setAccessError] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const term = search.trim().replace(/^@/, "").trim();

  async function find(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || !term) return;
    lock.current = true;
    setPending(true);
    setError("");
    setResult(undefined);
    setAccess([]);
    setAccessError(false);
    try {
      const response = await fetch("/api/admin/users?" + new URLSearchParams({ q: term }));
      if (!response.ok) {
        setError(errorMessage(response.status, en));
        return;
      }
      const data = await response.json();
      if (!Array.isArray(data.people) || !["owner", "moderator"].includes(data.role)) throw Error();
      setResult(data);
      try {
        const moderation = await readModeration("accounts", term);
        setAccess(moderation.accounts ?? []);
      } catch {
        setAccessError(true);
      }
    } catch {
      setError(errorMessage(0, en));
    } finally {
      lock.current = false;
      setPending(false);
    }
  }

  return (
    <>
      <div className="ac-box ac-admin-intro">
        <div className="ac-admin-intro-icon"><ShieldCheck aria-hidden /></div>
        <div>
          <h2>{t("الحسابات والشارات", "Accounts and badges")}</h2>
          <p>{role === "owner"
            ? t("راجع الوصول والتحذيرات، وغيّر الشارات أو صلاحيات المشرفين.", "Review account access and warnings, and update badges or moderator permissions.")
            : t("غيّر شارات التوثيق للأعضاء. صلاحيات المشرفين يديرها المالك فقط.", "Set verification badges for members. Only the owner manages moderator permissions.")}</p>
        </div>
      </div>
      <form onSubmit={find} role="search" className="ac-box ac-admin-search">
        <label htmlFor="ac-admin-search">{t("ابحث عن حساب", "Find an account")}</label>
        <div className="ac-admin-search-controls">
          <input id="ac-admin-search" value={search} onChange={e => setSearch(e.target.value)}
            type="search" maxLength={60} dir="auto"
            placeholder={t("الاسم الظاهر أو @اسم_المستخدم", "Display name or @handle")} />
          <button className="ac-btn" type="submit" disabled={pending || !term}><Search aria-hidden /> {t("بحث", "Search")}</button>
        </div>
      </form>
      <div className="ac-admin-results" aria-busy={pending}>
        {error && <p className="ac-box ac-admin-error" role="alert">{error}</p>}
        {pending && <p className="ac-admin-note" role="status">{t("جارٍ البحث…", "Searching…")}</p>}
        {accessError && <p className="ac-admin-error" role="alert">{t("تعذّر تحميل حالة الوصول. أعد البحث عشان تراجعها.", "Could not load account access. Search again to review it.")}</p>}
        {!pending && result && (
          <>
            <p className="ac-admin-note" role="status">
              {result.people.length ? t("نتائج البحث", "Search results") : t("مفيش حسابات مطابقة.", "No matching accounts.")}
            </p>
            {result.people.length > 0 && <ul className="ac-admin-list">
              {result.people.map(person => (
                <AdminAccount key={person.handle} person={person} actor={result.role} access={access.find(entry => entry.handle === person.handle)} onChange={change =>
                  setResult(old => old && { ...old, people: old.people.map(entry => entry.handle === person.handle ? { ...entry, ...change } : entry) })} />
              ))}
            </ul>}
          </>
        )}
        {!pending && !error && !result && <p className="ac-admin-empty"><UsersRound aria-hidden />{t("اكتب اسمًا أو اسم مستخدم للبدء.", "Enter a display name or handle to get started.")}</p>}
      </div>
    </>
  );
}

export function AdminPanel({ role }: { role: AdminRole }) {
  const { t } = useText();
  const [tab, select] = useState("overview");
  const options = [
    ["overview", t("نظرة عامة", "Overview"), ChartNoAxesColumn],
    ["accounts", t("الحسابات", "Accounts"), UsersRound],
    ...(role === "owner" ? [["mail", t("البريد", "Mail"), Mail] as const] : []),
    ["reports", t("البلاغات", "Reports"), Flag],
    ["content", t("المحتوى", "Content"), Layers3],
  ] as const;
  return <section className="ac-admin-panel">
    <nav className="ac-admin-nav" aria-label={t("أقسام الإدارة", "Administration sections")}>
      {options.map(([key, label, Icon]) => <button key={key} className="ac-soft" type="button"
        aria-pressed={key === tab} onClick={() => select(key)}><Icon aria-hidden /> {label}</button>)}
    </nav>
    {tab === "overview" && <AdminOverview />}
    {tab === "accounts" && <AdminAccounts role={role} />}
    {tab === "mail" && role === "owner" && <AdminMail />}
    {tab === "reports" && <AdminReports />}
    {tab === "content" && <AdminContent />}
  </section>;
}
