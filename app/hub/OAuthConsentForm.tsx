"use client";
import { useEffect,useRef,useState,type FormEvent } from "react";
import styles from "../oauth-consent.module.css";

export default function OAuthConsentForm({fields,en,host,name}:{name:string;fields:Record<string,string>;en:boolean;host:string}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(false),[ready,setReady]=useState(false);
 const pending=useRef(false);
 // The native cross-site POST redirect is blocked by form-action 'self'.
 // Don't enable the controls until the same-origin fetch handler is attached.
 useEffect(()=>{setReady(true);},[]);
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault(); if(!ready||pending.current)return;
  const form=new FormData(e.currentTarget,(e.nativeEvent as SubmitEvent).submitter);
  const body=new URLSearchParams();
  form.forEach((value,name)=>{if(typeof value==="string")body.append(name,value);});
  pending.current=true;setBusy(true);setError(false);
  try{
   const res=await fetch("/api/oauth/authorize",{method:"POST",body,headers:{Accept:"application/json"},redirect:"error"});
   if(!res.ok)throw Error();
   const data=await res.json(),target=new URL(data.location);
   if(target.protocol!=="https:" || target.hostname!==host || target.username || target.password)throw Error();
   window.location.assign(target.href);
  }catch{pending.current=false;setError(true);setBusy(false);}
 }
 return <form id="oauth-consent" action="/api/oauth/authorize" method="post" onSubmit={submit} className={styles.buttons} aria-busy={busy}>
  {Object.entries(fields).map(([name,value])=><input key={name} type="hidden" name={name} value={value}/>)}
  <button type="submit" disabled={!ready||busy} className={styles.allow} name="decision" value="allow"><span>{en?"Authorize":"السماح لـ"} <bdi>{name}</bdi></span></button>
  <button type="submit" disabled={!ready||busy} className={styles.deny} name="decision" value="deny">{en?"Cancel":"إلغاء"}</button>
  <noscript><p className={styles.signInNote}>{en?"Enable JavaScript to confirm or deny this request.":"فعّل JavaScript عشان تقدر توافق أو ترفض الطلب."}</p></noscript>
  {error&&<p className={styles.signInNote} role="alert">{en?"Could not complete authorization. Try again.":"تعذّر إكمال الإذن. حاول مرة أخرى."}</p>}
 </form>;
}
