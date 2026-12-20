"use client";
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
  const [selected,setSelected]=useState("");
  const [rank,setRank]=useState("1");
  const [days,setDays]=useState("7");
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
  function schedule(e:FormEvent){e.preventDefault();if(selected)void change({id:selected,rank:Number(rank),expiresAt:Date.now()+Number(days)*86400000});}
  const active=rows.filter(r=>r.expiresAt!==null);
  return <section className="ac-box ac-featured-admin ac-admin-pane" aria-busy={loading}>
    <AdminBlockTitle icon={Star} title={t("الأعمال المميّزة","Featured works")}
      note={t("اختار عمل منشور وحدّد ترتيبه ومدة ظهوره في «استكشف».","Choose a published work, its rank, and how long it appears in Explore.")}/>
    <form onSubmit={(e)=>{e.preventDefault();void load(query);}} className="ac-featured-form">
      <input type="search" aria-label={t("ابحث عن عمل","Find a work")} value={query} maxLength={80} onChange={e=>setQuery(e.target.value)} />
      <button type="submit" className="ac-soft"><Search size={15} aria-hidden/> {t("ابحث","Search")}</button>
    </form>
    {loading ? <AdminLoading en={en} variant="featured" /> : loadError ? <p role="alert">{loadError}</p> : <>
    <form onSubmit={schedule} className="ac-featured-form">
      <label>{t("العمل","Work")}<select value={selected} onChange={e=>setSelected(e.target.value)} required>
        <option value="">{t("اختار عمل","Select a work")}</option>
        {rows.filter(r=>r.eligible).map(r=><option key={r.id} value={r.id}>{r.title} · @{r.handle}</option>)}
      </select></label>
      <label>{t("الترتيب","Rank")}<input type="number" value={rank} onChange={e=>setRank(e.target.value)} min={1} max={maxFeaturedRank} required /></label>
      <label>{t("المدة بالأيام","Duration in days")}<input type="number" value={days} onChange={e=>setDays(e.target.value)} min={1} max={365} required /></label>
      <button type="submit" className="ac-btn" disabled={busy||!selected}>{t("حفظ التمييز","Save feature")}</button>
    </form>
    {active.length>0?<ul>{active.map(r=><li key={r.id}>
      <span><strong dir="auto">{r.rank}. {r.eligible?r.title:t("عمل غير متاح للعامة","Work not publicly available")}</strong>
        <small>{t("ينتهي","Ends")} {new Date(r.expiresAt!).toLocaleString(en?"en":"ar-EG")}</small></span>
      <button className="ac-soft" type="button" disabled={busy} onClick={()=>void change({id:r.id,remove:true})}>{t("إلغاء التمييز","Remove feature")}</button>
    </li>)}</ul>:<AdminEmpty icon={Star} title={t("مفيش أعمال مميّزة حاليًا.","No featured works right now.")}/>}
    </>}
    {feedback&&<p role="status">{feedback}</p>}
  </section>;
}
