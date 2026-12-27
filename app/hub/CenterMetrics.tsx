"use client";
import {useState,useEffect,useId} from "react";
import {UsersRound,Flag,Inbox,Ban,Layers3,ChevronLeft,ChevronRight} from "lucide-react";
import {useText} from "./Components";

type Target="accounts"|"reports"|"support"|"banned"|"content";
type Summary={inbox:number;today:number;counts:Record<string,number>};
export function CenterMetrics({overview,open}:{overview:{users:number;reports:number;banned:number;pending:number};open:(key:Target)=>void}){
 const {en,t}=useText(),id=useId().replace(/[^a-z0-9]/gi,"");
 const [period,setPeriod]=useState(7),[data,setData]=useState<Summary>(),[failed,fail]=useState(false),[rev,retry]=useState(0);
 useEffect(()=>{
   const ctrl=new AbortController();
   fetch("/api/admin/users?center=overview",{signal:ctrl.signal,cache:"no-store"}).then(async r=>{
     if(!r.ok)throw Error();
     const d=await r.json();
     const counts=JSON.parse(d.counts);
     if(!ctrl.signal.aborted)setData({...d,counts});
   }).catch(()=>{if(!ctrl.signal.aborted)fail(true)});
   return ()=>ctrl.abort();
 },[rev]);
 const cards=[
  [t("الحسابات","Accounts"),overview.users,UsersRound,"accounts","coral"],
  [t("بلاغات مفتوحة","Open reports"),overview.reports,Flag,"reports","gold"],
  [t("البريد الوارد","Inbox"),data?.inbox,Inbox,"support","mint"],
  [t("المحظورون","Banned"),overview.banned,Ban,"banned","red"]
 ] as const;
 const rows=[
  [t("محتوى للمراجعة","Content for review"),overview.pending,Layers3,"content"],
  [t("بلاغات مفتوحة","Open reports"),overview.reports,Flag,"reports"],
  [t("البريد الوارد","Inbox"),data?.inbox,Inbox,"support"]
 ] as const;
 const Arrow=en?ChevronRight:ChevronLeft;
 const series=Array.from({length:period},(_,i)=>data?.counts[data.today-period+1+i]??0);
 const max=Math.max(1,...series);
 const points=series.map((v,i)=>[5+i*470/(period-1),141-130*v/max]);
 const line=points.map(p=>p.join(",")).join(" ");
 return <>
  <div className="cd-stats">{cards.map(([label,n,Icon,key,tone])=>
   <button key={key} data-tint={tone} onClick={()=>open(key)}>
    <span>{label}</span><Icon/><strong>{n??"—"}</strong>
    <svg className="cd-spark" aria-hidden="true" viewBox="0 0 100 34" preserveAspectRatio="none"><path d="M1 32 16 16 31 23 51 7 63 17 99 2" fill="none" stroke="currentColor" strokeWidth="3"/></svg>
   </button>)}</div>
  <div className="cd-dash">
    <section className="cd-plot">
      <div><h3>{t("التفاعلات","Interactions")}</h3><select aria-label={t("الفترة","Period")} value={period} onChange={e=>setPeriod(Number(e.target.value))}>
      <option value="7">{t("آخر ٧ أيام","Last 7 days")}</option><option value="30">{t("آخر ٣٠ يومًا","Last 30 days")}</option></select></div>
      {failed?<button className="ac-soft" onClick={()=>{fail(false);retry(rev+1)}}>{t("إعادة المحاولة","Retry")}</button>:!data?<div className="cd-wait" aria-busy="true"/>:<>
      <p><strong>{series.reduce((x,y)=>x+y,0)}</strong> {t("تفاعلًا","interactions")}</p>
      <svg className="cd-graph" dir="ltr" viewBox="0 0 480 150" preserveAspectRatio="none" role="img" aria-label={t("الإعجابات والتعليقات والحفظ وإعادة النشر","Likes, comments, saves and reposts")}>
       <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#cc785c" stopOpacity=".42"/><stop offset="1" stopColor="#cc785c" stopOpacity="0"/></linearGradient></defs>
       {[10,54,98,142].map(y=><path key={y} d={"M5 "+y+"h470"} stroke="var(--border)" strokeDasharray="4 5" strokeWidth="1"/>)}
       <polygon points={"5,150 "+line+" 475,150"} fill={"url(#"+id+")"}/>
       <polyline points={line} fill="none" stroke="var(--rust)" strokeWidth="2.6" vectorEffect="non-scaling-stroke" strokeLinejoin="round"/>
       {points.map(([x,y],i)=><ellipse key={i} cx={x} cy={y} rx={period===7?4:2} ry={period===7?3.4:2} stroke="var(--rust)" strokeWidth="2" fill="var(--panel)"><title>{series[i]}</title></ellipse>)}
      </svg>
      <div className="cd-axis"><span>{t("اليوم","Today")}</span><span>{t("قبل "+(period-1)+" أيام",(period-1)+" days ago")}</span></div>
      </>}
    </section>
    <section className="cd-jobs"><h3>{t("تحتاج إلى مراجعة","Needs review")}</h3>
    {rows.map(([label,n,Icon,key])=><button key={key} onClick={()=>open(key)}><span><Icon/></span>{label}<b>{n??"—"}</b><Arrow/></button>)}</section>
  </div>
 </>
}
