"use client";
import {useEffect,useState} from "react";
import {Database,RefreshCw} from "lucide-react";
import {useText} from "./Components";
import {AdminLoading} from "./AdminLoading";
import type {DatabaseHealth} from "../../lib/database-health";
import "./database-admin.css";

export default function DatabaseAdmin(){
  const {t,en}=useText();
  const [step,setStep]=useState(0);
  const [result,setResult]=useState<DatabaseHealth>();
  const [failure,setFailure]=useState<"unavailable"|"forbidden">();
  useEffect(()=>{
    const controller=new AbortController();
    void (async()=>{
      try{
        const r=await fetch("/api/admin/database",{cache:"no-store",signal:controller.signal});
        if(r.status===403){
          if(!controller.signal.aborted)setFailure("forbidden");
          return;
        }
        if(!r.ok)throw Error();
        const payload=await r.json();
        if(payload.available!==true||!Array.isArray(payload.tables)||!Array.isArray(payload.migrations))throw Error();
        if(!controller.signal.aborted)setResult(payload);
      }catch{if(!controller.signal.aborted)setFailure("unavailable");}
    })();
    return ()=>controller.abort();
  },[step]);
  const summary={
    member_settings:t("تفضيلات الأعضاء","Member preferences"),session_security:t("أمان الجلسات","Session security"),
    moderation_access:t("صلاحيات الإدارة","Moderation permissions"),moderation_review:t("الإشراف والمراجعة","Moderation and review"),
    profile_media:t("وسائط الملف الشخصي","Profile media"),audit:t("سجل الإدارة","Admin audit log"),
    featured:t("الأعمال المميّزة","Featured works"),appeals:t("طلبات الاستئناف","Appeals"),
    health_history:t("سجل حالة المنصة","Platform health history"),
  };
  const state=(value:"ready"|"missing")=><span className="ac-db-indicator" data-ready={value==="ready"}>{value==="ready"?t("موجود","Present"):t("ناقص","Missing")}</span>;
  const refresh=()=>{setResult(undefined);setFailure(undefined);setStep(s=>s+1);};
  return <section className="ac-db-status">
    <div className="ac-box ac-db-header ac-admin-pane">
      <div><h2><Database size={19} aria-hidden/> {t("ملخّص الفحص","Check summary")}</h2>
        <p>{t("فحص للاتصال والبنية فقط. لا يقرأ بيانات الأعضاء، ولا يتحقق من سلامة البيانات أو النسخ الاحتياطية.","Connection and schema check only. It does not read member data or verify data integrity or backups.")}</p>
      </div>
      <button type="button" className="ac-soft" onClick={refresh} disabled={!result&&!failure}><RefreshCw size={15} aria-hidden/> {t("إعادة الفحص","Check again")}</button>
    </div>
    {!result&&!failure&&<AdminLoading en={en} variant="database"/>}
    {failure&&<p className="ac-box ac-db-error" role="alert">{failure==="forbidden"?t("الفحص متاح لفريق الإدارة بس.","Only staff can view this check."):t("ماقدرناش نكمّل الفحص حاليًا. جرّب تاني.","The database check could not finish. Try again.")}</p>}
    {result&&<>
      <div className="ac-db-metrics">
        <div className="ac-box"><small>{t("الاتصال","Connection")}</small><strong>{t("استجاب للفحص","Responded to check")}</strong></div>
        <div className="ac-box"><small>{t("زمن فحص البنية","Schema probe time")}</small><strong>{result.responseMs===0?t("أقل من ١ مللي ثانية","Less than 1 ms"):result.responseMs.toLocaleString(en?"en":"ar-EG")+" "+t("مللي ثانية","ms")}</strong></div>
        <div className="ac-box"><small>{t("آخر فحص","Checked")}</small><time dateTime={new Date(result.checkedAt).toISOString()}>{new Date(result.checkedAt).toLocaleString(en?"en":"ar-EG")}</time></div>
      </div>
      <div className="ac-db-groups">
        <section className="ac-box">
          <h3>{t("الجداول الأساسية","Important tables")}</h3>
          <ul>{result.tables.map(row=><li key={row.name}><code dir="ltr">{row.name}</code>{state(row.state)}</li>)}</ul>
        </section>
        <section className="ac-box">
          <h3>{t("جاهزية البنية","Schema readiness")}</h3>
          <p>{t("وجود عناصر البنية المتوقعة، مش سجل تنفيذ التحديثات.","Presence of expected schema objects, not migration history.")}</p>
          <ul>{result.migrations.map(row=><li key={row.key}><span>{summary[row.key as keyof typeof summary]??row.key}</span>{state(row.state)}</li>)}</ul>
        </section>
      </div>
    </>}
  </section>;
}
