"use client";
import {WindowBox} from "./CenterRecords";
import { withStatus } from "../../lib/error-status";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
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
import { ArrowDownUp, ChevronLeft, ChevronRight } from "lucide-react";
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

function AdminAccount({ person, actor, access, onChange, onModeration, onDeleted }: { person: Entry; actor: AdminRole; access?: ModerationAccount; onChange: (change: Change) => void; onModeration?: () => void; onDeleted?: () => void }) {
  const { en, t, path } = useText();
  const [badge, setBadge] = useState<Verification>(person.verification);
  const [confirmRole,confirm]=useState(false);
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
        <span className="cd-state" data-state={person.status}>{person.status==="banned"?t("محظور","Banned"):person.status==="warned"?t("تحذير","Warned"):t("سليم","Clear")}</span>
      </div>
      <div className="cr-stats"><div><small>{t("الدور","Role")}</small>{roleLabel}</div><div><small>{t("المساهمات","Contributions")}</small>{person.contributions??"—"}</div><div><small>{t("تاريخ الانضمام","Joined")}</small><bdi>{person.joined?new Date(person.joined*1000).toLocaleDateString(en?"en":"ar-EG"):"—"}</bdi></div></div>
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
      {allowRole&&<button className="ac-soft" disabled={pending} type="button" onClick={()=>confirm(true)}>{person.role==="moderator"?t("إرجاع لعضو","Return to member"):t("ترقية لمشرف","Promote to moderator")}</button>}
      {confirmRole&&<WindowBox title={t("تأكيد تغيير الدور","Confirm role change")} close={()=>confirm(false)}><p>{person.role==="moderator"?t("إرجاع لعضو","Return to member"):t("ترقية لمشرف","Promote to moderator")} <bdi>@{person.handle}</bdi></p><button className="ac-btn" onClick={()=>{confirm(false);void save({role:person.role==="moderator"?"member":"moderator"})}}>{t("تأكيد","Confirm")}</button></WindowBox>}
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

type Entry=Person & {joined?:number;contributions?:number;status:"banned"|"warned"|"clear"};
function AdminAccounts({initial}:{initial:string}) {
  const {en,t}=useText();
  const [search,setSearch]=useState(""),[group,setGroup]=useState(""),[state,setState]=useState(initial);
  const [reverse,sort]=useState(false),[skip,page]=useState(0),[version,reload]=useState(0);
  const [result,setResult]=useState<{role:AdminRole;people:Entry[];more:boolean}>();
  const [pending,setPending]=useState(true),[selected,setSelected]=useState<Entry>();
  const [error,setError]=useState(""),[deleted,setDeleted]=useState(false);
  const Arrow=en?ChevronRight:ChevronLeft;
  useEffect(()=>{
    if(selected)return;
    const ctrl=new AbortController();
    const timer=setTimeout(async()=>{
      try{
        const res=await fetch("/api/admin/users?"+new URLSearchParams({center:"directory",q:search,group,state,reverse:reverse?"1":"0",skip:String(skip)}),{signal:ctrl.signal,cache:"no-store"});
        if(!res.ok)throw res.status;
        const data=await res.json();
        if(!Array.isArray(data.people)||!["owner","moderator"].includes(data.role))throw 503;
        if(!ctrl.signal.aborted){
          if(!data.people.length&&skip){page(0);return}
          setResult(data);setError("");
        }
      }catch(err){if(!ctrl.signal.aborted)setError(errorMessage(Number(err),en))}
      finally{if(!ctrl.signal.aborted)setPending(false)}
    },search?280:0);
    return ()=>{clearTimeout(timer);ctrl.abort()};
  },[search,group,state,reverse,skip,version,en,selected]);
  function reset(){page(0);setPending(true);setDeleted(false)}
  const changePerson=(person:Person,change:Change)=>{
    setResult(old=>old&&({...old,people:old.people.map(entry=>entry.handle===person.handle?{...entry,...change}:entry)}));
    setSelected(old=>old?.handle===person.handle?{...old,...change}:old);
  };
  const searchForm=<div className="cd-wrap">
    {deleted&&<p role="status">{t("تم حذف الحساب","Account deleted")}</p>}
    <label className="cd-search"><Search/><input type="search" maxLength={60} value={search} onChange={e=>{reset();setSearch(e.target.value)}} placeholder={t("الاسم أو @المستخدم","Name or @handle")}/></label>
    <div className="cd-filters">
      <select aria-label={t("الحالة","Status")} value={state} onChange={e=>{reset();setState(e.target.value)}}>
        <option value="">{t("كل الحالات","All statuses")}</option><option value="clear">{t("سليم","Clear")}</option><option value="warned">{t("تحذير","Warned")}</option><option value="banned">{t("محظور","Banned")}</option>
      </select>
      <select aria-label={t("الدور","Role")} value={group} onChange={e=>{reset();setGroup(e.target.value)}}>
        <option value="">{t("كل الأدوار","All roles")}</option><option value="member">{t("عضو","Member")}</option><option value="moderator">{t("مشرف","Moderator")}</option><option value="owner">{t("المالك","Owner")}</option><option value="official">{t("رسمي","Official")}</option>
      </select>
      <button aria-pressed={reverse} aria-label={t("عكس الترتيب","Reverse order")} onClick={()=>{reset();sort(!reverse)}}><ArrowDownUp/></button>
    </div>
    {pending?<AdminLoading en={en} variant="accounts"/>:error?<button onClick={()=>reload(version+1)}>{error} · {t("إعادة المحاولة","Retry")}</button>:result&&<>
      <div className="cd-table">
        <div className="cd-row"><span>{t("الحساب","Account")}</span><span className="cr-wide">{t("الدور","Role")}</span><span>{t("الحالة","Status")}</span><span className="cr-wide">{t("التوثيق","Verification")}</span><span className="cr-wide">{t("المساهمات","Contributions")}</span></div>
        {result.people.map(p=><button key={p.handle} className="cd-row" onClick={()=>setSelected(p)}>
          <Byline person={p}/><span className="cr-wide">{p.role==="member"?t("عضو","Member"):p.role==="owner"?t("المالك","Owner"):p.role==="moderator"?t("مشرف","Moderator"):t("رسمي","Official")}</span>
          <span className="cd-state" data-state={p.status}>{p.status==="banned"?t("محظور","Banned"):p.status==="warned"?t("تحذير","Warned"):t("سليم","Clear")}</span>
          <span className="cr-wide">{p.verification==="none"?t("بدون","None"):p.verification==="pro"?t("احترافي","Pro"):t("عادي","Standard")}</span><span className="cr-wide">{p.contributions??"—"}</span><Arrow/>
        </button>)}
        {!result.people.length&&<p role="status">{t("لا توجد حسابات مطابقة","No matching accounts")}</p>}
      </div>
      {(skip>0||result.more)&&<div className="ac-between"><button className="ac-soft" disabled={!skip} onClick={()=>page(skip-30)}>{t("السابق","Previous")}</button><span>{skip/30+1}</span><button className="ac-soft" disabled={!result.more} onClick={()=>page(skip+30)}>{t("التالي","Next")}</button></div>}
    </>}
  </div>;
  if(!selected||!result) return searchForm;
  return <>{searchForm}<WindowBox title={t("إدارة الحساب","Manage account")} close={()=>setSelected(undefined)}>{selected.role==="official" ? <div className="ac-admin-results">

    <ul className="ac-admin-list"><AdminAccount person={selected} actor={result.role} onChange={change=>changePerson(selected,change)}/></ul>
  </div> :
  <AdminDossier key={selected.handle} handle={selected.handle} back={()=>setSelected(undefined)}
    controls={(data,refresh)=><ul className="ac-admin-list"><AdminAccount person={{...selected,...data.account}}
       actor={result.role} access={data.account??undefined}
       onModeration={refresh} onChange={change=>{changePerson(selected,change);refresh();}}
       onDeleted={()=>{setSelected(undefined);setDeleted(true);
         setResult(old=>old&&({...old,people:old.people.filter(person=>person.handle!==selected.handle)}));}}/></ul>}/>}</WindowBox></>;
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
  const [initial,setInitial]=useState("");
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
          const page=target==="reports"?"content":target==="banned"?"accounts":target;
          setInitial(target==="banned"?"banned":"");
          if(target==="reports"||target==="content") setContentSection(target==="reports"?"reports":"review");
          if(page==="accounts") setAccountSection("search");
          activate(page); buttons.current[page]?.focus();
        }} />}
        {key==="overview" && <RecentDecisions open={()=>{setToolsSection("audit");activate("tools");buttons.current.tools?.focus()}}/>}
        {key === "accounts" && <>
          <SectionButtons value={accountSection} choose={setAccountSection}
            options={[["search",t("بحث وإدارة","Search and manage")],["appeals",t("استئنافات الحسابات","Account appeals")]]} />
          <div hidden={accountSection!=="search"}><AdminAccounts key={initial} initial={initial}/></div>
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

