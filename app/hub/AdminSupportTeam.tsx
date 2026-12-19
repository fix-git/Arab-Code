"use client";
import { useEffect,useRef,useState } from "react";
import { ShieldCheck } from "lucide-react";
import { useText } from "./Components";
import { AdminBlockTitle } from "./AdminSurface";
import { AdminLoading } from "./AdminLoading";
import { useDecision } from "../Decision";

type Person={handle:string;displayName:string;enabled:number};
const endpoint="/api/admin/support";
export function AdminSupportTeam(){
  const {t,en}=useText();
  const confirm=useDecision();
  const [shown,show]=useState(false);
  const [rows,setRows]=useState<Person[]>();
  const [problem,fail]=useState(false);
  const [note,setNote]=useState("");
  const [pending,lockUi]=useState("");
  const gate=useRef(false);
  const [version,reload]=useState(0);
  useEffect(()=>{
    if(!shown)return;
    const ctl=new AbortController();
    fetch(endpoint+"?team=1",{cache:"no-store",signal:ctl.signal}).then(async r=>{
      if(!r.ok)throw Error();
      const data=await r.json();
      if(!Array.isArray(data.members))throw Error();
      if(!ctl.signal.aborted){setRows(data.members);fail(false);}
    }).catch(()=>{if(!ctl.signal.aborted)fail(true);});
    return()=>ctl.abort();
  },[shown,version]);
  async function change(person:Person) {
    if(gate.current)return;
    gate.current=true;
    try {
      const enabled=!person.enabled;
      if(!await confirm.ask({
        kind:enabled?"publish":"unpublish",
        title:enabled?t("ضيف المشرف لفريق الدعم؟","Add this moderator to the support team?"):t("شيل صلاحية الدعم؟","Remove support access?"),
        description:enabled?t("المشرف هيقدر يقرأ الرسائل الواردة لصندوق دعم المنصة.","This moderator will be able to read incoming support email."):
          t("المشرف مش هيقدر يفتح الرسائل بعد سحب الصلاحية.","The moderator will no longer be able to open support messages."),
        action:enabled?t("اسمح بالوصول","Grant access"):t("اسحب الصلاحية","Revoke access"),
        preview:"@"+person.handle,
      }))return;
      lockUi(person.handle);setNote("");
      const r=await fetch(endpoint,{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({staffHandle:person.handle,enabled})});
      if(!r.ok)throw Error();
      setRows(old=>old?.map(x=>x.handle===person.handle?{...x,enabled:Number(enabled)}:x));
      setNote(t("تم حفظ الصلاحية.","Access updated."));
    }catch{setNote(t("تعذّر تعديل الصلاحية. حدّث القائمة وحاول تاني.","Could not change access. Refresh the list and retry."));}
    finally{gate.current=false;lockUi("");}
  }
  return <details className="ac-box ac-admin-results ac-admin-pane" onToggle={e=>show(e.currentTarget.open)}>
    <summary>{t("صلاحيات فريق الدعم","Support team access")}</summary>
    {confirm.modal}
    {shown&&<>
      <AdminBlockTitle icon={ShieldCheck} title={t("مين يقدر يشوف البريد؟","Who can read support mail?")}
        note={t("أنت بس بشكل افتراضي. تقدر تدي الصلاحية لمشرف موجود أو تسحبها.","Only you by default. You can grant or revoke access for an existing moderator.")}/>
      {problem?<button type="button" className="ac-soft" onClick={()=>{fail(false);reload(n=>n+1);}}>{t("أعد التحميل","Try again")}</button>:
       !rows?<AdminLoading en={en} variant="accounts"/>:
       !rows.length?<p>{t("مفيش مشرفين مؤهلين للإضافة دلوقتي.","There are no eligible moderators to add yet.")}</p>:
       <ul className="ac-admin-list">{rows.map(r=><li className="ac-admin-row-head" key={r.handle}>
         <span>{r.displayName}<br/><bdi>@{r.handle}</bdi></span>
         <button className="ac-soft" type="button" disabled={!!pending} onClick={()=>void change(r)}>
           {r.enabled?t("اسحب الصلاحية","Revoke access"):t("اسمح بالوصول","Grant access")}
         </button>
       </li>)}</ul>}
      {note&&<p role="status">{note}</p>}
    </>}
  </details>;
}
