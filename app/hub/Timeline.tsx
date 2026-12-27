"use client";
import {createContext,useContext,useEffect,useRef,useState,type ReactNode} from "react";
import Link from "next/link";
import {Ban, ChartNoAxesColumn, ChevronLeft, ChevronRight, EllipsisVertical, Frown, Repeat2, Share2, VolumeX} from "lucide-react";
import {useRouter} from "next/navigation";
import {types,type Work} from "../../lib/hub";
import {Art,CommentButton,MarkButton,PinButton,PinnedBadge,titleOf,useText} from "./Components";
import {Avatar} from "./Avatar";
import {AccountName} from "./AccountName";
import type {Run} from "./pages";
import "./timeline.css";

const Local=createContext<{rules:string[];change:(key:string)=>void;scope:string}>({rules:[],change:()=>{},scope:""});
export function TimelinePreferences({viewer,children}:{viewer:string;children:ReactNode}){
 const scope="ac:feed:"+viewer+":";
 const [rules,set]=useState<string[]>([]);
 useEffect(()=>{
  const read=()=>{try{const r=JSON.parse(localStorage.getItem(scope+"filters")||"[]");if(Array.isArray(r))set(r.filter(k=>typeof k==="string"))}catch{}};
  read();window.addEventListener("storage",read);return()=>window.removeEventListener("storage",read);
 },[scope]);
 function change(key:string){
  const next=rules.includes(key)?rules.filter(k=>k!==key):[...rules,key];
  set(next);try{localStorage.setItem(scope+"filters",JSON.stringify(next))}catch{}
 }
 return <Local.Provider value={{rules,change,scope}}>{children}</Local.Provider>
}
function rule(w:Work,rules:string[]){
 return ["block:"+w.handle,"mute:"+w.handle,"hide:"+w.id].find(k=>rules.includes(k))
}
export function Options({w}:{w:Work}){
 const {t}=useText(),{rules,change}=useContext(Local);
 const ref=useRef<HTMLDialogElement>(null),start=useRef<number|null>(null);
 function close(){
  const el=ref.current;if(!el||el.dataset.closing)return;
  el.dataset.closing="1";
  el.animate([{transform:getComputedStyle(el).transform},{transform:"translateY(120%)"}],{duration:matchMedia("(prefers-reduced-motion:reduce)").matches?0:210,easing:"ease-in",fill:"forwards"}).finished.then(()=>{el.close();delete el.dataset.closing;el.getAnimations().forEach(a=>a.cancel());el.style.transform=""}).catch(()=>{});
 }
 const person=<bdi dir="ltr">@{w.handle}</bdi>
 return <><button className="tl-options" aria-label={t("خيارات المنشور","Post options")} onClick={()=>ref.current?.showModal()}><EllipsisVertical/></button>
 <dialog ref={ref} className="tl-menu" aria-label={t("خيارات المنشور","Post options")} onCancel={e=>{e.preventDefault();close()}} onClick={e=>{if(e.target===e.currentTarget)close()}}>
 <div><div className="tl-grip" onPointerDown={e=>{start.current=e.clientY;e.currentTarget.setPointerCapture(e.pointerId)}} onPointerMove={e=>{if(start.current!==null&&ref.current)ref.current.style.transform="translateY("+Math.max(-20,e.clientY-start.current)+"px)"}} onPointerCancel={()=>{start.current=null;if(ref.current)ref.current.style.transform=""}} onPointerUp={e=>{if(start.current!==null&&e.clientY-start.current>55)close();else if(ref.current)ref.current.style.transform="";start.current=null}}/>
 <button onClick={()=>{change("hide:"+w.id);close()}}><Frown/>{t("غير مهتم بهذا المنشور","Not interested in this post")}</button>
 <button onClick={()=>{change("mute:"+w.handle);close()}}><VolumeX/>{t("كتم","Mute")} {person}</button>
 <button onClick={()=>{change("block:"+w.handle);close()}}><Ban/>{t("حظر","Block")} {person}</button>
 <small>{t("تصفية المنشورات على هذا الجهاز فقط","Filters posts on this device only")}</small></div></dialog></>
}
function Views({w,detail}:{w:Work;detail:boolean}){
 const {scope}=useContext(Local),{t}=useText(),[count,set]=useState(0),last=useRef("");
 const key=scope+"views:"+w.id;
 useEffect(()=>{try{let n=Number(localStorage.getItem(key)||0);if(detail&&last.current!==key){last.current=key;localStorage.setItem(key,String(++n))}set(n)}catch{}},[key,detail]);
 const label=t("مشاهداتك على هذا الجهاز","Your views on this device");
 return <span className="tl-views" title={label} aria-label={label+" "+count}>{detail?count+" "+label:<><ChartNoAxesColumn/>{count}</>}</span>
}
export function Actions({w,run,detail=false}:{w:Work;run:Run;detail?:boolean}){
 const {t,path,en}=useText(),[msg,set]=useState("");
 const href=path("work/"+encodeURIComponent(w.id));
 async function share(){
  const url=new URL(href,location.origin).href;
  try{if(navigator.share)return await navigator.share({title:titleOf(w,en),url});
   await navigator.clipboard.writeText(url);set(t("تم نسخ الرابط","Link copied"));setTimeout(()=>set(""),2500)
  }catch(err){if((err as Error).name!=="AbortError")window.prompt(t("انسخ الرابط","Copy link"),url)}
 }
 const quote=t("إعادة النشر مع تعليق","Quote post");
 return <>{detail&&<div className="tl-date"><time suppressHydrationWarning>{new Date(w.updated).toLocaleString(en?"en":"ar-EG",{dateStyle:"medium",timeStyle:"short"})}</time> · <Views w={w} detail/></div>}
 <div className="tl-actions"><CommentButton w={w}/><Link title={quote} aria-label={quote} href={path("studio/post")+"?quote="+encodeURIComponent(w.id)}><Repeat2/></Link>
 <MarkButton w={w} run={run} like/>{!detail&&<Views w={w} detail={false}/>}<MarkButton w={w} run={run}/><button onClick={share} aria-label={t("مشاركة","Share")}><Share2/></button></div>
 {msg&&<small role="status">{msg}</small>}</>
}
export function Back(){
 const router=useRouter(),{path,en,t}=useText();
 return <button className="tl-back" aria-label={t("رجوع","Back")} onClick={()=>{let fromFeed=false;try{fromFeed=sessionStorage.getItem("ac-feed-return")===location.pathname;sessionStorage.removeItem("ac-feed-return")}catch{}if(history.length>1&&(fromFeed||document.referrer.startsWith(location.origin+"/")))router.back();else router.push(path("community"))}}>{en?<ChevronLeft/>:<ChevronRight/>}</button>
}
export function Filtered({w,children}:{w:Work;children:ReactNode}){
 const {rules,change}=useContext(Local),{t}=useText(),key=rule(w,rules);
 if(!key)return children;
 return <div className="tl-muted">{key.startsWith("hide:")?t("منشور مخفي","Hidden post"):key.startsWith("mute:")?t("حساب مكتوم","Muted account"):t("حساب محظور محليًا","Account blocked locally")} <button onClick={()=>change(key)}>{t("تراجع","Undo")}</button></div>
}
export function Timeline({items,sources,run}:{items:Work[];sources:string[];run:Run}){
 const {path,en,t}=useText(),[limit,set]=useState(30);
 return <div className="tl-feed">{items.slice(0,limit).map(w=>{
 const href=path("work/"+w.id),user=path("u/"+w.handle);
 return <Filtered w={w} key={w.id}><article className="tl-post">
 {!!w.pinned&&<div className="tl-pin"><PinnedBadge w={w}/></div>}
 <Link href={user} aria-label={w.handle}><Avatar person={w}/></Link>
 <div className="tl-body"><div className="tl-who"><Link href={user}><strong><AccountName name={w.displayName||w.handle} verification={w.displayName?w.verification:undefined}/></strong><bdi dir="ltr">@{w.handle}</bdi></Link>
 <time suppressHydrationWarning>{new Date(w.updated).toLocaleDateString(en?"en":"ar-EG",{day:"numeric",month:"short"})}</time>
 <PinButton w={w} run={run}/><Options w={w}/></div>
 <Link href={href} className="tl-content" onClick={()=>{try{sessionStorage.setItem("ac-feed-return",href)}catch{}}}><div dir="auto" className="tl-copy"><b>{titleOf(w,en)}</b>{w.summary&&<> — {w.kind==="post"?w.summary.replace(/!?(?:\[([^\]]+)\])\([^)]+\)/g,"$1").replace(/^#+\s*|\*\*|`/gm,""):w.summary}</>}</div>
 <span>{w.kind==="post"?t("قراءة المزيد","Read more"):types(t)[w.kind]+(w.tech?" · "+w.tech:"")}{w.price>0&&<bdi> · ${w.price}</bdi>}</span>
 {w.kind!=="post"&&<Art w={w} sources={sources}/>}</Link>
 <Actions w={w} run={run}/></div></article></Filtered>
 })}{items.length>limit&&<button className="ac-btn" onClick={()=>set(limit+30)}>{t("عرض المزيد","Show more")}</button>}</div>
}
