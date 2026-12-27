"use client";
import { withStatus } from "../../lib/error-status";

import { useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import Link from "next/link";
import { ChartNoAxesColumn, Database, Headset, Layers3, Mail, Search, ShieldCheck, SlidersHorizontal, UsersRound } from "lucide-react";
import { useText } from "./Components";
import { Byline } from "./Profile";
import type { AdminRole, AdminPerson as Person, AdminMutation as Change, Verification } from "../../lib/auth/admin";
import { AccountModeration, AdminContent, AdminOverview, AdminReports, type ModerationAccount } from "./AdminModeration";
import AdminDeleteAccount from "./AdminDeleteAccount";
import { AdminMail } from "./AdminMail";
import { AdminSupport } from "./AdminSupport";
import { LayoutGrid, X } from "lucide-react";
import { AdminLoading } from "./AdminLoading";
import { AdminAudit, AdminDossier, RecentDecisions } from "./AdminDirectory";
import { AdminAppeals } from "./AdminAppeals";
import { AdminBlockTitle, AdminEmpty } from "./AdminSurface";
import DatabaseAdmin from "./DatabaseAdmin";
import { AdminHealth } from "./AdminHealth";
import FeaturedWorksAdmin from "./FeaturedWorksAdmin";
import "./admin-panel.css";
import "./admin-suite.css";
import "./admin-center.css";

function errorMessage(status: number, en: boolean) {
  const messages = en
    ? { 400: "That request wasn't valid.", 403: "You don't have permission for this action.", 404: "This account could not be found.", 429: "Too many requests. Wait a moment and try again." }
    : { 400: "الطلب ده غير صالح.", 403: "معندكش صلاحية للإجراء ده.", 404: "الحساب ده مش موجود.", 429: "طلبات كتير في وقت قصير. استنى شوية وحاول تاني." };
  return messages[status as keyof typeof messages] ||
    (en ? "Something went wrong. Try again." : "حصلت مشكلة. حاول تاني.");
}

function AdminAccount({ person, actor, access, onChange, onModeration, onDeleted }: { person: Person; actor: AdminRole; access?: ModerationAccount; onChange: (change: Change) => void; onModeration?: () => void; onDeleted?: () => void }) {
  const { en, t, path } = useText();
  const [badge, setBadge] = useState<Verification>(person.verification);
  const [role, setRole] = useState<"member" | "moderator">(person.role === "moderator" ? "moderator" : "member");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean; activationGuide?: boolean }>();
  const requestPending = useRef(false);
  const allowBadge = actor === "owner" || person.role !== "owner";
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
        const {error} = await response.json().catch(() => ({} as {error?:string}));
        const text = error === "target_email_unverified"
          ? t("بريد الحساب ده لسه مش مفعّل. اطلب منه يسجّل الدخول ويكمّل تفعيل البريد، وبعدها جرّب الترقية تاني.",
            "This account’s email isn’t verified yet. Ask them to sign in and complete email verification, then try promoting them again.")
          : error === "origin"
            ? t("افتح صفحة الإدارة من رابط عرب كود الأساسي وحدّث الصفحة قبل ما تحاول تاني.",
              "Open Admin on the main Arab Code domain and refresh before trying again.")
            : errorMessage(response.status, en);
        setFeedback({ text:withStatus(response.status,text), error: true, activationGuide: error === "target_email_unverified" });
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
      {(allowBadge || allowRole) && <div className="ac-admin-account-controls">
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
      </div>}
      {access && !official && person.role !== "owner" && <AccountModeration account={access} onChange={onModeration} />}
      {onDeleted && !official && person.role!=="owner" &&
        <AdminDeleteAccount handle={person.handle} deleted={onDeleted}/>}
      {feedback && <>
        <p className={feedback.error ? "ac-admin-error" : "ac-admin-note"} role={feedback.error ? "alert" : "status"}>{feedback.text}</p>
        {feedback.activationGuide && <Link className="ac-soft" href={path("help/articles/activate-account#existing-account")} target="_blank" rel="noopener noreferrer">
          {t("دليل تفعيل الحساب الحالي","Existing account activation guide")}
        </Link>}
      </>}
    </li>
  );
}

function AdminAccounts() {
  const { en, t, path } = useText();
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<{ role: AdminRole; people: Person[] }>();
  const [pending, setPending] = useState(false);
  const [selected, setSelected] = useState<Person>();
  const [error, setError] = useState("");
  const [deleted, setDeleted] = useState(false);
  const lock = useRef(false);
  const term = search.trim().replace(/^@/, "").trim();

  async function find(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || !term) return;
    lock.current = true;
    setPending(true);
    setError("");
    setDeleted(false);
    setFilter("");
    setResult(undefined);
    setSelected(undefined);
    try {
      const response = await fetch("/api/admin/users?" + new URLSearchParams({ q: term }));
      if (!response.ok) {
        setError(withStatus(response.status,errorMessage(response.status, en)));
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

  const changePerson=(person:Person,change:Change)=>{
    setResult(old=>old&&({...old,people:old.people.map(entry=>entry.handle===person.handle?{...entry,...change}:entry)}));
    setSelected(old=>old?.handle===person.handle?{...old,...change}:old);
  };
  const [filter, setFilter] = useState("");
  const people = result?.people.filter(p=>!filter || p.role===filter || p.verification===filter) ?? [];
  const searchForm=<>
      {deleted && <p className="ac-box ac-admin-note" role="status">{t("تم حذف الحساب.","Account deleted.")}</p>}

      <form onSubmit={find} role="search" className="ac-box ac-admin-search ac-admin-pane ac-admin-account-search">
        <AdminBlockTitle icon={UsersRound} title={t("دليل الحسابات","Account directory")}
          note={t("اختار حساب عشان تراجع بياناته وإجراءاته من ملف واحد.","Open an account to review its details and moderation history.")}/>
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
        {pending && <AdminLoading en={en} variant="accounts" />}
        {!pending && result && (
          <>
            <div className="ac-admin-results-head" role="status">
              <strong>{result.people.length ? t("نتائج البحث", "Search results") : t("مفيش حسابات مطابقة.", "No matching accounts.")}</strong>
              {result.people.length > 0 && <small>{new Intl.NumberFormat(en ? "en" : "ar-EG").format(people.length)}</small>}
            </div>
            {result.people.length>0 && <select className="center-filter" aria-label={t("تصفية النتائج","Filter results")} value={filter} onChange={e=>setFilter(e.target.value)}>
              <option value="">{t("كل النتائج","All results")}</option>
              <option value="member">{t("الأعضاء","Members")}</option><option value="moderator">{t("المشرفون","Moderators")}</option>
              <option value="owner">{t("المالك","Owner")}</option><option value="standard">{t("توثيق عادي","Standard badge")}</option><option value="pro">{t("توثيق احترافي","Pro badge")}</option>
            </select>}
            {filter && !people.length && <p role="status">{t("لا توجد نتائج لهذا الفلتر","No matches for this filter")}</p>}
            {people.length > 0 && <ul className="ac-admin-list center-directory">
              {people.map(person => (
                <li key={person.handle} className="ac-box ac-admin-account-top ac-admin-account-result">
                  <Link href={path("u/"+person.handle)}><Byline person={person}/></Link>
                  <small>{person.role==="owner"?t("مالك","Owner"):person.role==="moderator"?t("مشرف","Moderator"):person.role==="official"?t("رسمي","Official"):t("عضو","Member")}</small><button type="button" className="ac-soft" onClick={()=>setSelected(person)}>{t("إدارة الحساب","Manage account")}</button>
                </li>
              ))}
            </ul>}
          </>
        )}
        {!pending && !error && !result && <AdminEmpty icon={Search}
          title={t("ابدأ بحساب معيّن","Start with an account")}
          note={t("ابحث بالاسم الظاهر أو اسم المستخدم. عناوين البريد مش ظاهرة هنا.","Search by display name or handle. Email addresses are not displayed here.")}/>}
      </div>
    </>;
  if(!selected||!result) return searchForm;
  if(selected.role==="official") return <div className="ac-admin-results">
    <button type="button" className="ac-soft" onClick={()=>setSelected(undefined)}>{t("نتائج البحث","Search results")}</button>
    <ul className="ac-admin-list"><AdminAccount person={selected} actor={result.role} onChange={change=>changePerson(selected,change)}/></ul>
  </div>;
  return <AdminDossier key={selected.handle} handle={selected.handle} back={()=>setSelected(undefined)}
    controls={(data,refresh)=><ul className="ac-admin-list"><AdminAccount person={{...selected,...data.account}}
       actor={result.role} access={data.account??undefined}
       onModeration={refresh} onChange={change=>{changePerson(selected,change);refresh();}}
       onDeleted={()=>{setSelected(undefined);setDeleted(true);
         setResult(old=>old&&({...old,people:old.people.filter(person=>person.handle!==selected.handle)}));}}/></ul>}/>;
}

type AdminTab = "overview" | "accounts" | "mail" | "content" | "tools" | "database" | "support";

function SectionButtons<T extends string>({value,choose,options}:{value:T;choose:(value:T)=>void;options: [T,string][]}) {
  const {t}=useText();
  if(options.length<2) return null;
  return <nav aria-label={t("عرض القسم", "Section view")} className="ac-admin-nav ac-admin-subnav">
    {options.map(([key,label])=><button type="button" className="ac-soft" aria-pressed={value===key}
      key={key} onClick={e=>{choose(key);e.currentTarget.scrollIntoView({inline:"center",block:"nearest"})}}>{label}</button>)}
  </nav>;
}

export function AdminPanel({ role }: { role: AdminRole }) {
  const { t, en } = useText();
  const id = useId();
  const [tab, select] = useState<AdminTab>("overview");
  const chooser = useRef<HTMLDialogElement>(null);
  const [accountsOpened, setAccountsOpened] = useState(false);
  const [accountSection, setAccountSection] = useState<"search"|"appeals">("search");
  const [contentSection, setContentSection] = useState<"review"|"reports"|"featured"|"appeals">("review");
  const [toolsSection, setToolsSection] = useState<"audit"|"health">("audit");
  const buttons = useRef<Partial<Record<AdminTab, HTMLButtonElement | null>>>({});
  const options = [
    ["overview", t("نظرة عامة", "Overview"), ChartNoAxesColumn, t("تابع حالة الحسابات والمحتوى والبلاغات من مكان واحد.", "See the current state of accounts, content and reports in one place.")],
    ["accounts", t("الحسابات", "Accounts"), UsersRound, t("ابحث عن عضو لإدارة التوثيق والوصول والتحذيرات.", "Find a member to manage verification, access and warnings.")],
    ["mail", t("البريد", "Mail"), Mail, t("راجع المرسل والمستلمين ومحتوى الرسالة قبل ما تأكّد الإرسال.", "Review the sender, recipients and message before you confirm sending.")],
    ["content", t("المحتوى", "Content"), Layers3, t("راجع الأعمال والتعليقات اللي مستنية قرار الإدارة.", "Review work and comments awaiting a staff decision.")],
    ["tools", t("الأدوات", "Tools"), SlidersHorizontal, t("تابع قرارات الإدارة وصحة المنصة.", "Track staff decisions and platform health.")],
    ["database",t("قاعدة البيانات","Database"),Database,
      t("افحص الاتصال وجاهزية جداول المنصة من غير تعديل أي بيانات.","Check the connection and schema without changing any data.")],
    ["support",t("فريق الدعم","Support team"),Headset,
      t("اقرأ رسائل الدعم الواردة ونظّم حالتها.","Read incoming support messages and organize their status.")],
  ] as const;
  const active = options.find(option => option[0] === tab) ?? options[0];
  function activate(next: AdminTab) {
    if (next === "accounts") setAccountsOpened(true);
    select(next);
    const button = buttons.current[next];
    if (button) {
      const bar = button.parentElement!;
      const rect = button.getBoundingClientRect();
      bar.scrollBy({left: rect.left + rect.width/2 - bar.getBoundingClientRect().left - bar.clientWidth/2, behavior:"instant"});
    }
  }
  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    const index = options.findIndex(option => option[0] === tab);
    const last = options.length - 1;
    const forward = (en ? "ArrowRight" : "ArrowLeft");
    const backward = (en ? "ArrowLeft" : "ArrowRight");
    const next = event.key === "Home" ? 0 : event.key === "End" ? last :
      event.key === forward || event.key === "ArrowDown" ? (index + 1) % options.length :
      event.key === backward || event.key === "ArrowUp" ? (index - 1 + options.length) % options.length : -1;
    if (next < 0) return;
    event.preventDefault();
    activate(options[next][0]);
    buttons.current[options[next][0]]?.focus();
  }
  return <section className="ac-admin-panel ac-center" data-staff-role={role}>
    <div className="ac-admin-tabbar" role="tablist" aria-label={t("أقسام الإدارة", "Administration sections")} onKeyDown={navigate}>
      {options.map(([key, label, Icon]) => <button key={key} className="ac-admin-tab" type="button"
        ref={element => { buttons.current[key] = element; }}
        role="tab" id={id + "-" + key} aria-controls={id + "-panel-" + key}
        aria-selected={key === active[0]} tabIndex={key === active[0] ? 0 : -1} onClick={() => activate(key)}>
        <Icon aria-hidden /> <span>{label}</span>
      </button>)}
    </div>
    <dialog className="center-jump" ref={chooser} aria-label={t("الأقسام","Sections")} onClick={e=>{if(e.target===e.currentTarget)chooser.current?.close()}}>
      <div><button type="button" className="ac-icon" aria-label={t("إغلاق","Close")} onClick={()=>chooser.current?.close()}><X/></button>
      {options.map(([key,label,Icon])=><button className="center-link" type="button" key={key} aria-current={tab===key?"page":undefined} onClick={()=>{chooser.current?.close();activate(key);buttons.current[key]?.focus({preventScroll:true})}}><Icon/>{label}</button>)}</div>
    </dialog>
    {options.map(([key, label]) => <div key={key} className="ac-admin-body" data-admin-section={key} role="tabpanel" aria-labelledby={id + "-" + key}
      id={id + "-panel-" + key} hidden={key !== active[0]} tabIndex={0}>
      {(key === active[0] || (key === "accounts" && accountsOpened)) && <>
        <div className="center-heading">
          <h2>{label}</h2>
          <small><ShieldCheck/>{role==="owner"?t("المالك","Owner"):t("مشرف","Moderator")}</small>
          <button className="ac-soft" type="button" onClick={()=>chooser.current?.showModal()}><LayoutGrid/>{t("الأقسام","Sections")}</button>
        </div>
        {key === "overview" && <AdminOverview open={target => {
          const page=target==="reports"?"content":target;
          if(target==="reports"||target==="content") setContentSection(target==="reports"?"reports":"review");
          if(target==="accounts") setAccountSection("search");
          activate(page); buttons.current[page]?.focus();
        }} />}
        {key==="overview" && <RecentDecisions open={()=>{setToolsSection("audit");activate("tools");buttons.current.tools?.focus()}}/>}
        {key === "accounts" && <>
          <SectionButtons value={accountSection} choose={setAccountSection}
            options={[["search",t("بحث وإدارة","Search and manage")],["appeals",t("استئنافات الحسابات","Account appeals")]]} />
          <div hidden={accountSection!=="search"}><AdminAccounts /></div>
          {key===active[0] && accountSection==="appeals" && <AdminAppeals scope="account" /> }
        </>}
        {key === "mail" && <AdminMail />}
        {key === "database" && <DatabaseAdmin />}
        {key === "support" && <AdminSupport />}
        {key === "content" && <>
          <SectionButtons value={contentSection} choose={setContentSection} options={[
            ["review",t("المراجعة","Review")],["reports",t("البلاغات","Reports")],
            ["featured",t("الأعمال المميّزة","Featured works")],["appeals",t("استئنافات المحتوى","Content appeals")],
          ]} />
          {contentSection==="review" && <AdminContent />}
          {contentSection==="reports" && <AdminReports />}
          {contentSection==="featured" && <FeaturedWorksAdmin />}
          {contentSection==="appeals" && <AdminAppeals scope="work" />}
        </>}
        {key === "tools" && <>
          <SectionButtons value={toolsSection} choose={setToolsSection} options={[
            ["audit",t("سجل القرارات","Decision log")],["health",t("صحة المنصة","Platform health")],
          ]} />
          {toolsSection==="health" ? <AdminHealth /> : <AdminAudit />}
        </>}
      </>}
    </div>)}
  </section>;
}
