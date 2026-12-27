"use client";
import {Records,RecordItem} from "./CenterRecords";
import { withStatus } from "../../lib/error-status";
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
  const [failure,setFailure]=useState<number|"unavailable">();
  useEffect(()=>{
    const controller=new AbortController();
    void (async()=>{
      try{
        const r=await fetch("/api/admin/database",{cache:"no-store",signal:controller.signal});
        if(!r.ok)throw r.status;
        const payload=await r.json();
        if(payload.available!==true||!Array.isArray(payload.tables)||!Array.isArray(payload.migrations))throw Error();
        if(!controller.signal.aborted)setResult(payload);
      }catch(error){if(!controller.signal.aborted)setFailure(typeof error==="number" ? error : "unavailable");}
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
      <div><h2><Database size={19} aria-hidden/> {t("فحص الاتصال","Check summary")}</h2>
{result&&<small>{result.tables.filter(r=>r.state==="ready").length} / {result.tables.length} · {result.responseMs} ms · {new Date(result.checkedAt).toLocaleString()}</small>}
      </div>
      <button type="button" className="ac-soft" onClick={refresh} disabled={!result&&!failure}><RefreshCw size={15} aria-hidden/> {t("إعادة الفحص","Check again")}</button>
    </div>
    {!result&&!failure&&<AdminLoading en={en} variant="database"/>}
    {failure&&<p className="ac-box ac-db-error" role="alert">{withStatus(failure,failure===403?t("الفحص متاح لفريق الإدارة بس.","Only staff can view this check."):t("ماقدرناش نكمّل الفحص حاليًا. جرّب تاني.","The database check could not finish. Try again."))}</p>}
    {result&&<>
<Records>

{result.tables.map(row=><RecordItem key={"table-"+row.name} kind="db" title={row.name} meta={t("جدول","Table")} status={row.state==="ready"?t("موجود","Present"):t("ناقص","Missing")}><code>{row.name}</code>{state(row.state)}<p>{result.responseMs} ms · {new Date(result.checkedAt).toLocaleString()}</p></RecordItem>)}
{result.migrations.map(row=><RecordItem key={"migration-"+row.key} kind="db" title={summary[row.key as keyof typeof summary]??row.key} meta={t("تحديث البنية","Migration")} status={row.state==="ready"?t("موجود","Present"):t("ناقص","Missing")}><code>{row.key}</code>{state(row.state)}</RecordItem>)}</Records>

    </>}
  </section>;
}

