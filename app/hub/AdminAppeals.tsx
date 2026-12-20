"use client";
import { withStatus } from "../../lib/error-status";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import type { Appeal, AppealDecision, AppealScope } from "../../lib/appeals";
import { FileText } from "lucide-react";
import { AdminBlockTitle, AdminEmpty } from "./AdminSurface";
import { AdminLoading } from "./AdminLoading";
import { useText } from "./Components";
import "./appeals.css";

function AdminAppealRow({row,onResolve,scope}:{row: Appeal; onResolve:()=>void; scope:AppealScope}) {
  const { en,t,path }=useText();
  const [reply,setReply]=useState("");
  const [decision,setDecision]=useState<AppealDecision>("upheld");
  const [pending,setPending]=useState(false);
  const [feedback,setFeedback]=useState("");
  async function resolve(e:FormEvent) {
    e.preventDefault();
    if (!reply.trim() || pending) return;
    setPending(true);
    setFeedback("");
    try {
      const res=await fetch("/api/admin/appeals?scope="+scope,{
        method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:row.id,reply,decision}),
      });
      if (!res.ok) throw res.status;
      onResolve();
    } catch (code) {setFeedback(withStatus(code,t("تعذّر حفظ الرد. ممكن يكون مشرف تاني رد قبلك. حدّث القائمة وحاول تاني.","Could not save the reply. Another reviewer may have already responded. Refresh the list and try again.")));}
    finally {setPending(false);}
  }
  return <li className="ac-box ac-appeal-card">
    <div className="ac-appeal-heading"><strong dir="auto">{scope==="account"?t("اعتراض على حظر","Ban appeal"):row.title}</strong>
      {row.filed && <time suppressHydrationWarning dateTime={new Date(row.filed).toISOString()}>{new Date(row.filed).toLocaleDateString(en?"en":"ar-EG")}</time>}</div>
    {row.handle && <Link href={path("u/"+row.handle)}><bdi>@{row.handle}</bdi></Link>}
    <small>{row.eligible ? t("الإجراء الأصلي ما زال ساريًا","Original action is still in effect") : t("الإجراء الأصلي تغيّر أو انتهى","Original action has changed or ended")}</small>
    <p dir="auto">{row.message}</p>
    {row.decision ? <div className="ac-appeal-reply">
      <strong>{row.decision==="upheld"?t("تم تثبيت القرار","Decision upheld"):t("تم الرد بعد المراجعة","Replied after review")}</strong><p dir="auto">{row.reply}</p>
    </div> : <form className="ac-appeal-form" onSubmit={e=>void resolve(e)}>
      <label>{t("نتيجة المراجعة","Review outcome")}
        <select value={decision} onChange={e=>setDecision(e.target.value as AppealDecision)} disabled={pending}>
          <option value="upheld">{t("تثبيت القرار","Uphold decision")}</option>
          <option value="reconsidered">{t("الرد بعد إعادة النظر","Respond after reconsideration")}</option>
        </select>
      </label>
      <label>{t("رد خاص لصاحب الحساب","Private reply to the account holder")}
        <textarea value={reply} onChange={e=>setReply(e.target.value)} rows={3} maxLength={720} dir="auto" required disabled={pending} />
      </label>
      <button className="ac-btn" type="submit" disabled={pending||!reply.trim()}>{t("حفظ النتيجة وإرسال الرد","Save outcome and reply")}</button>
      {feedback && <p role="alert">{feedback}</p>}
    </form>}
  </li>;
}
export function AdminAppeals({scope}: {scope:AppealScope}) {
  const { t,en }=useText();
  const [rows,setRows]=useState<Appeal[]>([]);
  const [failure,setFailure]=useState<unknown>();
  const [pending,setPending]=useState(true);
  const [revision,setRevision]=useState(0);
  const [tab,setTab]=useState<"open"|"resolved">("open");
  const [feedback,setFeedback]=useState("");
  useEffect(()=>{
    const controller=new AbortController();
    fetch("/api/admin/appeals?scope="+scope,{cache:"no-store",signal:controller.signal}).then(async res=>{
      if(!res.ok) throw res.status;
      const data=await res.json();
      if(!Array.isArray(data.appeals)) throw Error();
      if(!controller.signal.aborted) {setRows(data.appeals);setFailure(undefined);}
    }).catch(error=>{if(!controller.signal.aborted) setFailure(error);})
      .finally(()=>{if(!controller.signal.aborted) setPending(false);});
    return ()=>controller.abort();
  },[scope,revision]);
  const shown=rows.filter(row=>tab==="open"?!row.decision:!!row.decision);
  function refresh() {setPending(true);setRevision(n=>n+1);}
  return <section className="ac-admin-results" aria-busy={pending}>
    <div className="ac-box ac-admin-results ac-admin-pane">
      <AdminBlockTitle icon={FileText} title={scope==="account"?t("استئنافات الحسابات","Account appeals"):t("استئنافات المحتوى","Content appeals")}
        note={t("الرد خاص. تغيير الحظر أو ظهور العمل إجراء منفصل.","Replies are private. Changing a ban or work visibility is a separate action.")}/>
      <label className="ac-admin-field">{t("الاستئنافات","Appeals")}
        <select value={tab} onChange={e=>setTab(e.target.value as "open"|"resolved")}>
          <option value="open">{t("في الانتظار","Waiting")}</option>
          <option value="resolved">{t("تمت مراجعتها","Reviewed")}</option>
        </select>
      </label>
      <button type="button" className="ac-soft" disabled={pending} onClick={refresh}>{t("تحديث القائمة","Refresh list")}</button>
    </div>
    {feedback && <p role="status">{feedback}</p>}
    {failure ? <p role="alert">{withStatus(failure,t("تعذّر تحميل الاستئنافات.","Appeals could not be loaded."))}</p> :
      pending ? <AdminLoading en={en} variant="appeals"/> :
      shown.length ? <ul className="ac-appeal-list">{shown.map(row=><AdminAppealRow key={row.id} row={row} scope={scope} onResolve={()=>{setFeedback(t("تم حفظ الرد الخاص.","Private reply saved."));refresh();}} />)}</ul> :
      <AdminEmpty icon={FileText} title={t("مفيش استئنافات في القائمة دي.","There are no appeals in this list.")}/>}
  </section>;
}
