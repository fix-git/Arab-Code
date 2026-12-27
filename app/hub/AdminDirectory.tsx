"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, History, Search } from "lucide-react";
import { useText } from "./Components";
import { AdminBlockTitle, AdminEmpty } from "./AdminSurface";
import { AdminLoading, type AdminLoadingVariant } from "./AdminLoading";
import { adminError } from "./AdminModeration";
import type { AdminPerson } from "../../lib/auth/admin";

type AuditRow = {id:number; actor:string; actorRole:"owner"|"moderator"; action:string; target:string; detail:string; created:number};
type Work = {id:string; title:string; kind:string; state:"live"|"pending"|"hidden"|"deleted"; updated:number};
type Report = {id:string; item:string; reason:string; state:"open"|"closed"; created:number};
type Notice = {id:number; message:string; created:number};
export type Dossier = {
  account: (Pick<AdminPerson,"handle"|"displayName"|"role"|"verification"> & {banUntil:number|null}) | null;
  works:Work[]; reports:Report[]; warnings:Notice[]; audit:AuditRow[];
};

function useRead<T>(view:"account"|"audit", q:string) {
  const [state,setState]=useState<{q:string; data?:T; error?:unknown}>();
  const [version,refresh]=useState(0);
  useEffect(()=>{
    const ctl=new AbortController();
    fetch("/api/admin/moderation?"+new URLSearchParams({view,q}),{cache:"no-store",signal:ctl.signal})
      .then(r=>{if(!r.ok) throw r.status; return r.json() as Promise<T>;})
      .then(data=>{if(!ctl.signal.aborted) setState({q,data});})
      .catch(error=>{if(!ctl.signal.aborted) setState({q,error});});
    return ()=>ctl.abort();
  },[q,view,version]);
  return {...(state?.q===q?state:{}),retry:()=>{setState(undefined);refresh(v=>v+1);}};
}
function When({value}:{value:number}) {
  const {en}=useText();
  return <time dateTime={new Date(value).toISOString()}>{new Date(value).toLocaleString(en?"en-GB":"ar-EG")}</time>;
}
function ReadState({error,retry,variant}:{error?:unknown;retry:()=>void;variant?:AdminLoadingVariant}) {
  const {t,en}=useText();
  return error===undefined?<AdminLoading en={en} variant={variant}/>:
    <div className="ac-box ac-admin-results"><p role="alert">{adminError(error,en)}</p>
      <button className="ac-soft" type="button" onClick={retry}>{t("حاول تاني","Try again")}</button>
    </div>;
}
const labels: Record<string,[string,string]> = {
  "account:delete":["حذف حساب نهائيًا","Permanently deleted account"],
  badge:["تغيير شارة التوثيق","Changed verification badge"],role:["تغيير صلاحية","Changed account role"],
  ban:["إيقاف حساب","Suspended account"],unban:["إلغاء إيقاف","Restored account access"],warn:["تحذير خاص","Sent a private warning"],
  "work:hide":["إخفاء عمل","Hid work"],"work:restore":["إظهار عمل","Restored work"],"work:delete":["حذف عمل","Removed work"],
  "work:approve":["اعتماد نشر عمل","Approved work"],"comment:approve":["اعتماد تعليق","Approved comment"],
  "comment:delete":["رفض تعليق قيد المراجعة","Rejected pending comment"],premoderation:["تغيير وضع مراجعة النشر","Changed review setting"],
  "report:close":["إغلاق بلاغ","Closed report"],"report:reopen":["إعادة فتح بلاغ","Reopened report"],
  "appeal:accept":["قرار: إعادة النظر في الاستئناف","Marked appeal for reconsideration"],"appeal:reject":["تأييد القرار بعد الاستئناف","Upheld decision after appeal"],
  "feature:save":["تعديل تثبيت عمل","Updated featured work"],"feature:remove":["إلغاء تثبيت عمل","Removed featured work"],
};
function Actions({rows}:{rows:AuditRow[]}) {
  const {t}=useText();
  if(!rows.length) return <AdminEmpty icon={History} title={t("مفيش قرارات مسجلة في العرض ده.","No recorded decisions in this view.")}/>;
  return <ol className="ac-admin-list ac-admin-history">{rows.map(row=>{
    const message=labels[row.action];
    const detail=row.action==="ban"?(row.detail==="0"?t("دائم","Permanent"):null):
      ({on:t("تفعيل","Enabled"),off:t("إيقاف","Disabled"),none:t("بلا شارة","No badge"),standard:t("عادي","Standard"),pro:"Pro",member:t("عضو","Member"),moderator:t("مشرف","Moderator")} as Record<string,string>)[row.detail];
    return <li key={row.id} className="ac-admin-history-row">
      <History aria-hidden />
      <div><strong>{message?t(...message):t("قرار إدارة","Staff decision")}</strong>
        <p>{row.actor?<bdi>@{row.actor}</bdi>:t("حساب إداري","Staff account")}
          {row.target&&<> · <bdi>{row.target}</bdi></>}{detail&&<> · {detail}</>}
          {row.action==="ban"&&Number(row.detail)>0&&<> · {t("لحد ","Until ")}<When value={Number(row.detail)} /></>}
        </p>
      </div>
      <small><When value={row.created}/></small>
    </li>;
  })}</ol>;
}

export function AdminAudit() {
  const {t}=useText();
  const [draft,setDraft]=useState(""),[query,setQuery]=useState("");
  const {data,error,retry}=useRead<{audit:AuditRow[]}>("audit",query);
  return <section className="ac-box ac-admin-results ac-admin-pane ac-admin-audit">
    <AdminBlockTitle icon={History} title={t("سجل قرارات الإدارة","Staff decision log")}
      note={t("آخر ١٠٠ قرار مطابق للبحث من وقت تفعيل السجل. نصوص الرسائل الخاصة مش موجودة هنا.","Up to 100 matching decisions since this log was enabled. Private message text is not included.")}/>
    <form className="ac-admin-search-controls" role="search" onSubmit={e=>{e.preventDefault();const q=draft.trim().replace(/^@/,"");if(q===query) retry();else setQuery(q);}}>
      <input type="search" aria-label={t("ابحث في سجل القرارات","Search decision log")} placeholder={t("اسم المستخدم أو معرّف العنصر","Handle or item ID")} maxLength={80} value={draft} onChange={e=>setDraft(e.target.value)} dir="auto" />
      <button className="ac-soft" type="submit"><Search aria-hidden /> {t("بحث","Search")}</button>
    </form>
    {data&&!error?<Actions rows={data.audit}/>:<ReadState {...{error,retry}} variant="audit"/>}
  </section>;
}

export function AdminDossier({handle,back,controls}:{handle:string;back:()=>void;controls:(data:Dossier,refresh:()=>void)=>React.ReactNode}) {
  const {t,en,path}=useText();
  const {data,error,retry}=useRead<Dossier>("account",handle);
  const Chevron=en?ChevronLeft:ChevronRight;
  const heading="ac-admin-dossier-title";
  const states={live:t("منشور","Published"),hidden:t("مخفي","Hidden"),pending:t("قيد المراجعة","Awaiting review"),deleted:t("محذوف","Removed")};
  return <section aria-labelledby={heading} className="ac-admin-results">
    <header className="ac-box ac-admin-results">
      <div className="ac-admin-actions">
        <button type="button" autoFocus className="ac-soft" onClick={back}><Chevron aria-hidden />{t("نتائج البحث","Search results")}</button>
        <Link className="ac-soft" href={path("u/"+handle)}>{t("الملف العام","Public profile")}</Link>
      </div>
      <h2 id={heading}>{t("ملف المستخدم للإدارة","Account dossier")} · <bdi>@{handle}</bdi></h2>
    </header>
    {!data||error?<ReadState {...{error,retry}} variant="dossier"/>:!data.account?<p role="status">{t("الحساب ده مش موجود.","Account not found.")}</p>:<>
      {controls(data,retry)}
      <div className="ac-admin-dossier-grid">
        <section className="ac-box ac-admin-results"><h3>{t("أحدث الأعمال (حتى ٢٥)","Recent work (up to 25)")}</h3>
          {data.works.length?<ul className="ac-admin-list ac-admin-history">{data.works.map(w=><li key={w.id}>
            {w.state==="live"?<Link href={path("work/"+w.id)} dir="auto">{w.title}</Link>:<strong dir="auto">{w.title}</strong>}
            <p>{states[w.state]} · <When value={w.updated}/></p>
          </li>)}</ul>:<p>{t("مفيش أعمال منشورة أو خاضعة للمراجعة.","No published or moderated work.")}</p>}
        </section>
        <section className="ac-box ac-admin-results"><h3>{t("أحدث البلاغات (حتى ٢٥)","Recent reports (up to 25)")}</h3>
          {data.reports.length?<ul className="ac-admin-list ac-admin-history">{data.reports.map(r=><li key={r.id}>
            <p dir="auto">{r.reason}</p><small>{r.state==="open"?t("مفتوح","Open"):t("مغلق","Closed")} · <When value={r.created}/></small>
          </li>)}</ul>:<p>{t("مفيش بلاغات مرتبطة بالحساب.","No reports linked to this account.")}</p>}
        </section>
        <section className="ac-box ac-admin-results"><h3>{t("آخر التحذيرات الخاصة","Recent private warnings")}</h3>
          {data.warnings.length?<ul className="ac-admin-list ac-admin-history">{data.warnings.map(n=><li key={n.id}>
            <p dir="auto">{n.message}</p><small><When value={n.created}/></small>
          </li>)}</ul>:<p>{t("مفيش تحذيرات متاحة للعرض.","No warnings available to show.")}</p>}
        </section>
        <section className="ac-box ac-admin-results"><h3>{t("سجل قرارات الحساب","Account decision history")}</h3><Actions rows={data.audit}/></section>
      </div>
    </>}
  </section>;
}

export function RecentDecisions({open}:{open:()=>void}) {
  const {t}=useText();
  const {data,error,retry}=useRead<{audit:AuditRow[]}>("audit","");
  return <section className="ac-box ac-admin-results">
    <div className="ac-between"><h3>{t("آخر القرارات","Recent decisions")}</h3>
      <button type="button" className="ac-soft" onClick={open}>{t("السجل الكامل","Full log")}</button>
    </div>
    {data&&!error?<Actions rows={data.audit.slice(0,3)}/>:<ReadState {...{error,retry}} variant="audit"/>}
  </section>;
}
