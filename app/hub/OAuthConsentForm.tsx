"use client";
import { useState,type FormEvent } from "react";
import styles from "../oauth-provider.module.css";

export default function OAuthConsentForm({fields,en,host}:{fields:Record<string,string>;en:boolean;host:string}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(false);
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault(); if(busy)return;
  const form=new FormData(e.currentTarget,(e.nativeEvent as SubmitEvent).submitter);
  const body=new URLSearchParams();
  form.forEach((value,name)=>{if(typeof value==="string")body.append(name,value);});
  setBusy(true);setError(false);
  try{
   const res=await fetch("/api/oauth/authorize",{method:"POST",body,headers:{Accept:"application/json"},redirect:"error"});
   if(!res.ok)throw Error();
   const data=await res.json(),target=new URL(data.location);
   if(target.protocol!=="https:" || target.hostname!==host || target.username || target.password)throw Error();
   window.location.assign(target.href);
  }catch{setError(true);setBusy(false);}
 }
 return <form action="/api/oauth/authorize" method="post" onSubmit={submit} className={styles.actions}>
  {Object.entries(fields).map(([name,value])=><input key={name} type="hidden" name={name} value={value}/>)}
  <button disabled={busy} className={styles.primary} name="decision" value="allow">{en?"Authorize":"سماح"}</button>
  <button disabled={busy} className={styles.secondary} name="decision" value="deny">{en?"Deny":"رفض"}</button>
  {error&&<p role="alert">{en?"Could not complete authorization. Try again.":"تعذّر إكمال الإذن. حاول مرة أخرى."}</p>}
 </form>;
}
