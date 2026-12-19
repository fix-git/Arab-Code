"use client";
import { useCallback,useEffect,useRef,useState,type FormEvent } from "react";
import OAuthAppLogo from "./OAuthAppLogo";
import styles from "../oauth-provider.module.css";
type App={id:string;name:string;redirect:string;logo?:string|null};
type Apps={own:App[];approved:App[]};
export default function OAuthApps({en}:{en:boolean}){
 const t=(ar:string,english:string)=>en?english:ar;
 const [apps,setApps]=useState<Apps|null>(null),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[secret,setSecret]=useState<{id:string;secret:string}|null>(null);
 const saving=useRef(false);
 const [confirm,setConfirm]=useState<{id:string;action:"delete"|"revoke"}|null>(null);
 const load=useCallback(async()=>{
  try{
   const response=await fetch("/api/oauth/apps",{cache:"no-store"});
   if(!response.ok)throw Error();
   setApps(await response.json());setError("");
  }catch{setError("load");}
 },[]);
 useEffect(()=>{void load();},[load]);
 async function save(data:Record<string,string>){
  if(saving.current)return;
  saving.current=true;
  setBusy(true);setError("");
  try{
   const r=await fetch("/api/oauth/apps",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
   if(!r.ok){const f=await r.json().catch(()=>({}));setError(f.error==="invalid_app"?"invalid":f.error==="limit_or_forbidden"?"limit":f.error==="duplicate_app"?"duplicate":"save");return;}
   if(data.action==="create")setSecret(await r.json());
   else setConfirm(null);
   await load();
  }catch{setError("save");}finally{saving.current=false;setBusy(false);}
 }
 async function changeLogo(id:string,file?:File){
  setError("");
  if(file && file.size>1024*1024){setError("logoSize");return;}
  if(file && !["image/png","image/jpeg","image/webp","image/gif"].includes(file.type)){setError("logoFormat");return;}
  setBusy(true);
  try{
   const r=await fetch(`/api/oauth/apps/${id}/logo`,file?{
    method:"PUT",headers:{"Content-Type":file.type},body:file
   }:{method:"DELETE"});
   if(!r.ok){setError(r.status===413?"logoSize":r.status===415?"logoFormat":"save");return;}
   await load();
  }catch{setError("save");}finally{setBusy(false);}
 }
 function create(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  const d=new FormData(e.currentTarget);
  void save({action:"create",name:String(d.get("name")??""),redirect:String(d.get("redirect")??"")});
 }
 function rows(list:App[],action:"delete"|"revoke"){
  return list.length?<ul className={styles.list}>{list.map(app=><li key={app.id}>
   <div className={styles.appIdentity}><OAuthAppLogo name={app.name} logo={app.logo}/><div>
    <strong dir="auto">{app.name}</strong><code dir="ltr">{app.redirect}</code>{action==="delete" && <code dir="ltr">{app.id}</code>}
   </div></div>
   {action==="delete"&&<div className={styles.logoControls}>
    <label className={styles.secondary} aria-disabled={busy}>
     {app.logo?t("تغيير الصورة","Change logo"):t("رفع صورة","Upload logo")}
     <input className={styles.fileInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={busy}
       aria-label={t(`صورة ${app.name}`,`Logo for ${app.name}`)}
       onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";if(f)void changeLogo(app.id,f);}}/>
    </label>
    {app.logo&&<button type="button" className={styles.secondary} disabled={busy} onClick={()=>void changeLogo(app.id)}>{t("إزالة الصورة","Remove logo")}</button>}
   </div>}
   {confirm?.id===app.id&&confirm.action===action?<div className={styles.confirm}>
    <p>{action==="delete"?t("حذف التطبيق وإلغاء وصول كل مستخدميه؟","Delete this app and revoke access for everyone?"):t("إلغاء وصول التطبيق لحسابك؟","Revoke this app’s access to your account?")}</p>
    <button className={styles.primary} disabled={busy} onClick={()=>void save({action,id:app.id})}>{t("تأكيد","Confirm")}</button>
    <button className={styles.secondary} disabled={busy} onClick={()=>setConfirm(null)}>{t("رجوع","Cancel")}</button>
   </div>:<button className={styles.secondary} disabled={busy} onClick={()=>setConfirm({id:app.id,action})}>{action==="delete"?t("حذف التطبيق","Delete app"):t("إلغاء الوصول","Revoke access")}</button>}
  </li>)}</ul>:<p>{t("مفيش تطبيقات هنا لسه.","No apps yet.")}</p>;
 }
 const messages:Record<string,string>={
  duplicate:t("عندك تطبيق بنفس الاسم ورابط الرجوع. هتلاقيه في «تطبيقاتك».","You already have an app with this name and callback URL. Find it under Your apps."),
  logoSize:t("حجم الصورة لازم يكون ١ ميجابايت أو أقل.","The logo must be 1 MB or smaller."),
  logoFormat:t("اختار صورة PNG أو JPG أو WebP أو GIF صالحة.","Choose a valid PNG, JPG, WebP or GIF image."),
  load:t("تعذّر تحميل التطبيقات.","Could not load the apps."),invalid:t("اكتب اسم تطبيق واضح ورابط رجوع HTTPS كامل. مثال: https://example.com/auth/callback","Enter an app name and exact HTTPS callback URL, e.g. https://example.com/auth/callback"),limit:t("الحد الأقصى ١٠ تطبيقات لكل حساب.","A verified account can register up to 10 apps."),save:t("تعذّر حفظ التغيير. حاول تاني.","Could not save the change. Try again.")};
 return <>
  {error&&<p className={styles.notice} role="alert">{messages[error]} {error==="load"&&<button className={styles.secondary} onClick={()=>void load()}>{t("إعادة المحاولة","Retry")}</button>}</p>}
  {!apps&&!error&&<p role="status">{t("جارٍ التحميل…","Loading…")}</p>}
  {apps&&<>
  <p className={styles.logoHint}><a className={styles.brand} href={`/${en?"en":"ar"}/help/articles/oauth-apps`}>{t("دليل إنشاء وربط تطبيقات OAuth","Guide: create and connect OAuth apps")}</a></p>
  {secret?<section className={styles.notice} aria-label="Client credentials">
   <strong>{t("انسخ السر دلوقتي. مش هيظهر مرة تانية.","Copy the secret now. It won’t be shown again.")}</strong>
   <label>Client ID<input readOnly dir="ltr" value={secret.id} onFocus={e=>e.currentTarget.select()}/></label>
   <label>Client Secret<input readOnly dir="ltr" value={secret.secret} onFocus={e=>e.currentTarget.select()}/></label>
   <button className={styles.secondary} type="button" onClick={()=>setSecret(null)}>{t("تم الحفظ","I’ve saved it")}</button>
  </section>:<form onSubmit={create} className={styles.form}>
   <h2>{t("سجّل تطبيق جديد","Register an application")}</h2>
   <label>{t("اسم التطبيق","App name")}<input name="name" minLength={2} maxLength={64} required dir="auto"/></label>
   <label>{t("رابط الرجوع","Callback URL")}<input name="redirect" type="url" dir="ltr" maxLength={512} required placeholder="https://example.com/auth/callback"/></label>
   <button className={styles.primary} disabled={busy}>{t("إنشاء التطبيق","Register application")}</button>
  </form>}
  <h2>{t("تطبيقاتك","Your apps")}</h2>
  {apps.own.length>0&&<p className={styles.logoHint}>{t("صورة التطبيق بتظهر للمستخدمين على شاشة الموافقة. اختار صورة مربّعة لنتيجة أفضل.","The logo is shown to users on the authorization screen. Square images work best.")}</p>}
  {rows(apps.own,"delete")}
  <h2>{t("تطبيقات سمحت لها بالدخول","Authorized apps")}</h2>{rows(apps.approved,"revoke")}
  <details className={styles.guide}><summary>{t("بيانات الربط للمطوّرين","Integration details")}</summary>
   <p>Authorization Code + PKCE S256 · <code>profile</code></p>
   <code dir="ltr">https://arabcode.bmg-inc.web.id/{en?"en":"ar"}/oauth/authorize</code>
   <code dir="ltr">https://arabcode.bmg-inc.web.id/api/oauth/token</code>
   <code dir="ltr">https://arabcode.bmg-inc.web.id/api/oauth/userinfo</code>
   <p>{t("احتفظ بالسر في السيرفر فقط. استخدم معرّف id، مش اسم المستخدم، عشان تربط الحساب. مفيش بريد أو refresh token في النسخة دي.","Keep your secret on your server. Link users by id, not username. No email address or refresh token is available in this version.")}</p>
  </details>
  </>}
 </>;
}
