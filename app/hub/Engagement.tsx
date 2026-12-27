"use client";
import {createContext,useContext,useEffect,useMemo,useRef,useState} from "react";
import type {Snapshot,Work} from "../../lib/hub";
type Metrics={id:string;views:number;reposts:number;reposted:number};
async function request<T>(op:string,ids:string[],on?:boolean,profile?:string):Promise<T>{
 const res=await fetch("/api/engagement",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({op,ids,on,profile})});
 if(!res.ok)throw Error(String(res.status));
 return res.json();
}
export function rank(items:Work[],now:number){
 const score=(w:Work)=>{
  const age=Math.max(0,now-Math.max(w.updated,w.repostTime||0))/3600000;
  const signals=w.likes+2*w.saves+3*Math.min(w.replies,20)+4*(w.reposts||0);
  const quality=signals/(25+(w.views||0)+signals);
  return (1+Math.log1p(signals)+3*quality+0.15*Math.log1p(w.views||0))/Math.pow(1+age/24,0.75);
 };
 return [...items].sort((a,b)=>b.pinned-a.pinned||score(b)-score(a)||b.updated-a.updated);
}

const BOOST_MS=2*60*60*1000;
const publication=(w:Work)=>w.publishedAt??w.updated;
// Apply filters before reserving discovery slots. Reposts do not reset publication time.
export function communityOrder(items:Work[],filter:string,now:number){
 const newest=(a:Work,b:Work)=>publication(b)-publication(a)||a.id.localeCompare(b.id);
 const pins=items.filter(w=>w.pinned>0).sort((a,b)=>b.pinned-a.pinned||newest(a,b));
 const rest=items.filter(w=>!w.pinned).sort(newest);
 if(filter==="new")return [...pins,...rest];
 if(filter==="hot")return [...pins,...rank(rest,0)];
 const clock=now||items[0]?.feedTime||0;
 const fresh=rest.filter(w=>publication(w)<=clock&&publication(w)>clock-BOOST_MS).slice(0,3);
 const reserved=new Set(fresh);
 return [...pins,...fresh,...rank(rest.filter(w=>!reserved.has(w)),clock)];
}

export function useSocial(base:Snapshot,place:string,profile=""){
 const [extra,setExtra]=useState<Work[]>([]);
 const [stats,setStats]=useState<Record<string,Metrics>>({});
 const [now,setNow]=useState(0);
 useEffect(()=>{
  if(place!=="community")return;
  let timer:number|undefined;
  const tick=()=>{
   window.clearTimeout(timer);
   const time=Date.now();
   setNow(time);
   let next=Infinity;
   for(const w of base.works){
    if(!w.live||w.pinned)continue;
    const end=publication(w)+BOOST_MS;
    if(end>time)next=Math.min(next,end);
   }
   if(Number.isFinite(next))timer=window.setTimeout(tick,Math.min(next-time,BOOST_MS));
  };
  tick();
  document.addEventListener("visibilitychange",tick);
  window.addEventListener("pageshow",tick);
  return ()=>{
   window.clearTimeout(timer);
   document.removeEventListener("visibilitychange",tick);
   window.removeEventListener("pageshow",tick);
  };
 },[place,base]);
 const account=base.me.handle;
 const pending=useRef(new Set<string>()),seen=useRef(new Set<string>());
 const [revision,refresh]=useState(0);
 useEffect(()=>{
  if(!account||!["community","u"].includes(place))return;
  let active=true;
  request<Work[]>("list",[],undefined,place==="u"?profile:"").then(rows=>{if(active)setExtra(rows)}).catch(()=>{});
  return()=>{active=false};
 },[place,profile,account,revision]);
 const data=useMemo(()=>{
  const works=new Map(base.works.map(w=>[w.id,w]));
  for(const row of extra){
   const original=works.get(row.id);
   works.set(row.id,{...row,...original,via:row.via,repostTime:row.repostTime});
  }
  return {...base,works:[...works.values()].map(w=>({...w,...stats[w.id]}))};
 },[base,extra,stats]);
 const keys=JSON.stringify(data.works.filter(w=>w.live).map(w=>w.id));
 useEffect(()=>{
  if(!["home","community","saved","work","u","explore","marketplace"].includes(place))return;
  let active=true;
  const ids:string[]=JSON.parse(keys);
  for(let i=0;i<ids.length;i+=100){
   request<Metrics[]>("stats",ids.slice(i,i+100)).then(rows=>{
    if(!active)return;
    setStats(previous=>({...Object.fromEntries(rows.map(r=>[r.id,r])),...previous}));

   }).catch(()=>{});
  }
  return()=>{active=false};
 },[keys,place,account]);
 const controls=useMemo(()=>({
  account,
  view(id:string){
   if(!account||seen.current.has(id))return;
   seen.current.add(id);
   request<Metrics[]>("view",[id]).then(([r])=>{
    if(r)setStats(old=>({...old,[id]:{...(old[id]||r),views:r.views}}));
   }).catch(()=>seen.current.delete(id));
  },
  async repost(id:string,on:boolean){
   if(pending.current.has(id))return;
   pending.current.add(id);
   try{
    const [r]=await request<Metrics[]>("repost",[id],on);
    if(!r||!!r.reposted!==on)throw Error("unavailable");
    setStats(old=>({...old,[id]:r}));
    refresh(n=>n+1);
   }finally{pending.current.delete(id)}
  }
 }),[account]);
 return {data,now,controls};
}
export const Engagement=createContext<ReturnType<typeof useSocial>["controls"]|null>(null);
export function useImpression(id:string){
 const ref=useRef<HTMLDivElement>(null),social=useContext(Engagement);
 useEffect(()=>{
  const el=ref.current?.closest("article");
  if(!el||!social?.account)return;
  let timer=0,inView=false;
  function check(){
   clearTimeout(timer);
   if(inView&&document.visibilityState==="visible")timer=window.setTimeout(()=>social?.view(id),2000);
  }
  const observer=new IntersectionObserver(([entry])=>{
   inView=entry.isIntersecting&&entry.intersectionRect.height>=Math.min(100,entry.boundingClientRect.height*.5);
   check();
  },{threshold:[0,.05,.1,.2,.3,.5,.75,1]});
  observer.observe(el);document.addEventListener("visibilitychange",check);
  return()=>{observer.disconnect();clearTimeout(timer);document.removeEventListener("visibilitychange",check)};
 },[id,social]);
 return ref;
}
