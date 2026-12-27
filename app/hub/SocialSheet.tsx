"use client";
import {useRef,useState} from "react";
import {Share2,Link2,Mail,MessageSquare,Send,Check,Phone} from "lucide-react";
import {titleOf,useText} from "./Components";
import type {Work} from "../../lib/hub";
export function SocialSheet({w}:{w:Work}){
 const {t,path,en}=useText(),ref=useRef<HTMLDialogElement>(null);
 const [url,set]=useState(""),[status,note]=useState("");
 const start=useRef<number|null>(null);
 const title=titleOf(w,en),link=encodeURIComponent(url),name=encodeURIComponent(title),both=name+"%20"+link;
 const options=[
  ["WhatsApp","https://wa.me/?text="+both,"#138950",<Phone key="wa"/>],
  [t("فيسبوك","Facebook"),"https://www.facebook.com/sharer/sharer.php?u="+link,"#1877f2","f"],
  [t("تيليجرام","Telegram"),"https://t.me/share/url?url="+link+"&text="+name,"#208fc8",<Send key="tg"/>],
  ["X","https://twitter.com/intent/tweet?text="+name+"&url="+link,"#101010","𝕏"],
  ["Threads","https://www.threads.net/intent/post?text="+both,"#242426","@"],
  ["LinkedIn","https://www.linkedin.com/sharing/share-offsite/?url="+link,"#0a66c2","in"],
  ["SMS","sms:?body="+both,"#3966bc",<MessageSquare key="sms"/>],
  [t("البريد","Email"),"mailto:?subject="+name+"&body="+both,"#b65a43",<Mail key="mail"/>]
 ] as const;
 function close(){
  const d=ref.current;if(!d||d.dataset.leaving)return;
  d.dataset.leaving="1";
  d.animate([{transform:getComputedStyle(d).transform},{transform:"translateY(115%)"}],{duration:matchMedia("(prefers-reduced-motion:reduce)").matches?0:230,fill:"forwards",easing:"ease-in"}).finished.then(()=>{
   d.close();d.getAnimations().forEach(a=>a.cancel());d.style.transform="";delete d.dataset.leaving;
  }).catch(()=>{});
 }
 async function copy(){
  try{await navigator.clipboard.writeText(url);note(t("تم النسخ","Copied"))}
  catch{window.prompt(t("نسخ الرابط","Copy link"),url)}
 }
 async function share(){
  if(!navigator.share)return copy();
  try{await navigator.share({title,url});close()}catch(e){if((e as Error).name!=="AbortError")await copy()}
 }
 return <><button aria-label={t("مشاركة","Share")} onClick={()=>{
  set(location.origin+path("work/"+encodeURIComponent(w.id)));note("");ref.current?.showModal();
 }}><Share2/></button>
 <dialog className="tl-menu tl-share" ref={ref} onCancel={e=>{e.preventDefault();close()}} aria-label={t("مشاركة","Share")} onClick={e=>{if(e.target===e.currentTarget)close()}}>
 <div><div className="tl-grip" onPointerDown={e=>{start.current=e.clientY;e.currentTarget.setPointerCapture(e.pointerId)}} onPointerMove={e=>{
  if(start.current===null||!ref.current)return;
  ref.current.style.transform="translateY("+Math.max(-28,e.clientY-start.current)+"px)";
 }} onPointerCancel={()=>{start.current=null;if(ref.current)ref.current.style.transform=""}} onPointerUp={e=>{
  if(start.current!==null&&e.clientY-start.current>48)close();
  else if(ref.current){const d=ref.current;d.animate([{transform:getComputedStyle(d).transform},{transform:"translateY(0)"}],{duration:180});d.style.transform=""}
  start.current=null;
 }}/>
 <div className="tl-scroll">
 <button onClick={share}><i><Share2/></i>{t("مشاركة","Share")}</button>
 <button onClick={copy}><i>{status?<Check/>:<Link2/>}</i>{status||t("نسخ الرابط","Copy link")}</button>
 {options.map(([label,dest,color,icon])=><a key={label} href={dest} target="_blank" rel="noopener noreferrer" onClick={close}><i style={{background:color}}>{icon}</i>{label}</a>)}
 </div></div></dialog></>
}
