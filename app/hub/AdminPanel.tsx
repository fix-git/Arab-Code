"use client";

import { useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { Search, ShieldCheck, UsersRound } from "lucide-react";
import { useText } from "./Components";
import { Byline } from "./Profile";
import type { AdminRole, AdminPerson as Person, AdminMutation as Change, Verification } from "../../lib/auth/admin";
import "./admin-panel.css";

function errorMessage(status: number, en: boolean) {
  const messages = en
    ? { 400: "That request wasn't valid.", 403: "You don't have permission for this action.", 404: "This account could not be found.", 429: "Too many requests. Wait a moment and try again." }
    : { 400: "الطلب ده غير صالح.", 403: "معندكش صلاحية للإجراء ده.", 404: "الحساب ده مش موجود.", 429: "طلبات كتير في وقت قصير. استنى شوية وحاول تاني." };
  return messages[status as keyof typeof messages] ||
    (en ? "Something went wrong. Try again." : "حصلت مشكلة. حاول تاني.");
}

function AdminAccount({ person, actor, onChange }: { person: Person; actor: AdminRole; onChange: (change: Change) => void }) {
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
      {feedback && <p className={feedback.error ? "ac-admin-error" : "ac-admin-note"} role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
    </li>
  );
}

export function AdminPanel({ role }: { role: AdminRole }) {
  const { en, t } = useText();
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<{ role: AdminRole; people: Person[] }>();
  const [pending, setPending] = useState(false);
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
    try {
      const response = await fetch("/api/admin/users?" + new URLSearchParams({ q: term }));
      if (!response.ok) {
        setError(errorMessage(response.status, en));
        return;
      }
      const data = await response.json();
      if (!Array.isArray(data.people) || !["owner", "moderator"].includes(data.role)) throw Error();
      setResult(data);
    } catch {
      setError(errorMessage(0, en));
    } finally {
      lock.current = false;
      setPending(false);
    }
  }

  return (
    <section className="ac-admin-panel">
      <div className="ac-box ac-admin-intro">
        <div className="ac-admin-intro-icon"><ShieldCheck aria-hidden /></div>
        <div>
          <h2>{t("الشارات والصلاحيات", "Badges and permissions")}</h2>
          <p>{role === "owner"
            ? t("غيّر شارات التوثيق وحدّد مين يقدر يديرها كمشرف.", "Set verification badges and choose which members can moderate them.")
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
        {!pending && result && (
          <>
            <p className="ac-admin-note" role="status">
              {result.people.length ? t("نتائج البحث", "Search results") : t("مفيش حسابات مطابقة.", "No matching accounts.")}
            </p>
            {result.people.length > 0 && <ul className="ac-admin-list">
              {result.people.map(person => (
                <AdminAccount key={person.handle} person={person} actor={result.role} onChange={change =>
                  setResult(old => old && { ...old, people: old.people.map(entry => entry.handle === person.handle ? { ...entry, ...change } : entry) })} />
              ))}
            </ul>}
          </>
        )}
        {!pending && !error && !result && <p className="ac-admin-empty"><UsersRound aria-hidden />{t("اكتب اسمًا أو اسم مستخدم للبدء.", "Enter a display name or handle to get started.")}</p>}
      </div>
    </section>
  );
}
