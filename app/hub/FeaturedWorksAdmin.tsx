"use client";
import {Records,RecordItem} from "./CenterRecords";
import { withStatus } from "../../lib/error-status";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {Search,Star} from "lucide-react";
import {useText} from "./Components";
import {maxFeaturedRank,type FeaturedEntry,type FeaturedPatch} from "../../lib/featured-works";
import "./featured-works.css";
import { AdminBlockTitle, AdminEmpty } from "./AdminSurface";
import { AdminLoading } from "./AdminLoading";

export default function FeaturedWorksAdmin(){
  const {t,en}=useText();
  const [rows,setRows]=useState<(FeaturedEntry&{eligible:number})[]>([]);
  const [query,setQuery]=useState("");
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(true);
  const [loadError,setLoadError]=useState("");
  const [feedback,setFeedback]=useState("");
  const generation=useRef(0);
  async function load(term:string){
    const pending=++generation.current;
    setLoading(true);setLoadError("");
    try{
      const r=await fetch("/api/admin/featured?"+new URLSearchParams({q:term}),{cache:"no-store"});
      if(!r.ok)throw r.status;
      const out=await r.json();
      if(pending===generation.current)setRows(out.works);
    }catch(error){if(pending===generation.current)setLoadError(withStatus(error,t("تعذّر تحميل الأعمال.","Could not load works.")));}
    finally{if(pending===generation.current)setLoading(false);}
  }
  useEffect(()=>{void load("");return()=>{++generation.current;};},[]);
  async function change(input:FeaturedPatch){
    if(busy)return;
    setBusy(true);setFeedback("");
    try{
      const r=await fetch("/api/admin/featured",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(input)});
      if(r.status===409){setFeedback(withStatus(r.status,t("الترتيب مستخدم أو العمل لم يعد متاحًا للتثبيت.","That rank is in use or the work is no longer eligible.")));return;}
      if(!r.ok)throw r.status;
      setFeedback(t("تم الحفظ.","Saved."));await load(query);
    }catch(error){setFeedback(withStatus(error,t("ماقدرناش نحفظ التغيير.","Could not save the change.")));}
    finally{setBusy(false);}
  }
  return <section className="ac-box ac-featured-admin ac-admin-pane" aria-busy={loading}>
    <form onSubmit={(e)=>{e.preventDefault();void load(query);}} className="ac-featured-form">
      <input type="search" aria-label={t("ابحث عن عمل","Find a work")} value={query} maxLength={80} onChange={e=>setQuery(e.target.value)} />
      <button type="submit" className="ac-soft"><Search size={15} aria-hidden/> {t("ابحث","Search")}</button>
    </form>
    {loading ? <AdminLoading en={en} variant="featured" /> : loadError ? <p role="alert">{loadError}</p> : <>
<Records search={false}>{rows.filter(r=>r.eligible||r.expiresAt!==null).map(r=><RecordItem key={r.id} kind="star" title={r.title} meta={"@"+r.handle+(r.expiresAt?" · "+r.rank:"")} status={r.expiresAt?t("مميّز","Featured"):t("متاح","Available")}>
{r.expiresAt&&<small>{t("ينتهي","Ends")} {new Date(r.expiresAt).toLocaleString()}</small>}
{!!r.eligible&&<form className="cr-feature" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);void change({id:r.id,rank:Number(f.get("rank")),expiresAt:Date.now()+Number(f.get("days"))*86400000})}}>
<label>{t("الترتيب","Rank")}<input type="number" name="rank" min={1} max={maxFeaturedRank} defaultValue={r.rank||1} required/></label>
<label>{t("المدة بالأيام","Duration in days")}<input type="number" name="days" min={1} max={365} defaultValue={7} required/></label>
<button className="ac-btn" disabled={busy}>{t("حفظ التمييز","Save feature")}</button></form>}
{r.expiresAt!==null&&<button className="ac-soft" disabled={busy} onClick={()=>void change({id:r.id,remove:true})}>{t("إلغاء التمييز","Remove feature")}</button>}
{feedback&&<p role="status">{feedback}</p>}</RecordItem>)}</Records>

    </>}
    {feedback&&<p role="status">{feedback}</p>}
  </section>;
}

