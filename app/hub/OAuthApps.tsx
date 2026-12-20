"use client";
import { withStatus } from "../../lib/error-status";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect,useState,useRef,type FormEvent,type ReactNode } from "react";
import { ArrowUpRight,BookOpen,ChevronLeft,ChevronRight,CircleAlert,CodeXml,Copy,Globe2,ImagePlus,KeyRound,LayoutGrid,Link2,Plus,Settings2,ShieldCheck,SlidersHorizontal,Trash2 } from "lucide-react";
import OAuthAppLogo from "./OAuthAppLogo";
import OAuthLogoCrop,{LogoColorField} from "./OAuthLogoCrop";
import { appLogoColor,defaultLogoColor,logoMaxBytes,logoTypes,oauthAppLimit } from "../../lib/oauth-app-media";
import styles from "../oauth-provider.module.css";

type App={id:string;name:string;redirect:string;logo?:string|null;logoColor?:string|null;homepage?:string;description?:string;showDetails?:number;createdAt?:number};
type Data={own:App[];approved:App[]};
type Fields={name:string;redirect:string;homepage:string;description:string};
type T=(ar:string,en:string)=>string;

export default function OAuthApps({en,page="list",embedded=false}:{en:boolean;page?:string;embedded?:boolean}){
 const t:T=(ar,eng)=>en?eng:ar,router=useRouter(),lang=en?"en":"ar",RootArrow=en?ChevronRight:ChevronLeft;
 const root=`/${lang}/settings/oauth-apps`, docs=`/${lang}/help/articles/oauth-apps`;
 const [status,setStatus]=useState<number>();
 const [apps,setApps]=useState<Data>(),[loading,setLoading]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [busy,setBusy]=useState(false),[tab,setTab]=useState<"general"|"options"|"advanced">("general"),[remove,setRemove]=useState(false);
 const [revoke,setRevoke]=useState(""),[secret,setSecret]=useState<{id:string;secret:string}>();
 const [crop,setCrop]=useState<File>();
 const lock=useRef(false), credentialHeading=useRef<HTMLHeadingElement>(null);
 const app=apps?.own.find(x=>x.id===page), list=page==="list", create=page==="new";
 const full=(apps?.own.length??0)>=oauthAppLimit;

 async function load(signal?:AbortSignal){
  try{
   const r=await fetch("/api/oauth/apps",{cache:"no-store",signal});
   if(!r.ok)throw r.status;
   const data=await r.json() as Data;
   if(!signal?.aborted){setApps(data);setError("");setStatus(undefined);}
  }catch(error){if(!signal?.aborted){setStatus(typeof error==="number"?error:undefined);setError("load");}}
  finally{if(!signal?.aborted)setLoading(false);}
 }
 useEffect(()=>{const c=new AbortController();void load(c.signal);return()=>c.abort();},[]);
 useEffect(()=>{if(secret)credentialHeading.current?.focus();},[secret]);
 useEffect(()=>{
  if(list||create)return;
  const sync=()=>{const hash=window.location.hash.slice(1);setTab(hash==="options"||hash==="advanced"?hash:"general");};
  sync();window.addEventListener("hashchange",sync);
  return()=>window.removeEventListener("hashchange",sync);
 },[list,create]);

 const errors:Record<string,string>={
  load:t("تعذّر تحميل تطبيقاتك.","Could not load your applications."),
  invalid_app:t("راجع الاسم والروابط. رابط الرجوع لازم يكون HTTPS ومطابق للرابط على خادمك.","Check the name and URLs. The callback must be an exact HTTPS URL."),
  duplicate_app:t("عندك بالفعل تطبيق بنفس الاسم ورابط الرجوع.","An app with this name and callback already exists."),
  limit_or_forbidden:t("وصلت للحد الأقصى: ٣ تطبيقات OAuth لكل حساب.","You’ve reached the limit of 3 OAuth apps per account."),
  rate_limited:t("طلبت تغييرات كتير في وقت قصير. جرّب تاني بعد شوية.","Too many changes. Try again in a few minutes."),
  not_found:t("التطبيق مش موجود أو مش تابع لحسابك.","This app is unavailable or isn’t owned by your account."),
  invalid_color:t("اختار لونًا صالحًا من ٦ خانات، مثل #FAF7F3.","Choose a valid six-digit color, e.g. #FAF7F3."),
  logoSize:t("حجم الصورة لازم يكون ١ ميجابايت أو أقل.","The logo must be 1 MB or smaller."),
  logoFormat:t("اختار صورة PNG أو JPG أو WebP أو GIF صالحة.","Choose a valid PNG, JPG, WebP or GIF image."),
  save:t("تعذّر حفظ التغيير. جرّب تاني.","Could not save the change. Try again."),
 };
 async function action(payload:Record<string,string|boolean>){
  if(lock.current)return;
  lock.current=true;setBusy(true);setError("");setStatus(undefined);setNotice("");
  try{
   const r=await fetch("/api/oauth/apps",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
   if(!r.ok)setStatus(r.status);
   const out=await r.json();
   if(!r.ok){setError(Object.hasOwn(errors,out.error)?out.error:"save");return;}
   if(payload.action==="create"){setSecret(out);return;}
   if(payload.action==="delete"){router.push(root);return;}
   if(payload.action==="revoke")setRevoke("");
   setNotice(t("تم حفظ التغيير.","Change saved."));
   await load();
  }catch{setError("save");}finally{lock.current=false;setBusy(false);}
 }
 function openCrop(file:File){
  if(lock.current)return;
  setError("");setStatus(undefined);setNotice("");
  if(file.size>logoMaxBytes){setError("logoSize");return;}
  if(!logoTypes.includes(file.type)){setError("logoFormat");return;}
  setCrop(file);
 }
 async function logo(file?:File,color?:string):Promise<boolean>{
  if(!app || lock.current)return false;
  lock.current=true;setBusy(true);setError("");setStatus(undefined);setNotice("");
  try{
   const r=await fetch(`/api/oauth/apps/${app.id}/logo`,file?{method:"PUT",headers:{"Content-Type":file.type,...(color?{"X-OAuth-Logo-Color":color}:{})},body:file}:{method:"DELETE"});
   if(!r.ok){setStatus(r.status);setError(r.status===413?"logoSize":r.status===415?"logoFormat":"save");return false;}
   const x=await r.json();
   setApps(data=>data&&({...data,own:data.own.map(a=>a.id===app.id?{...a,logo:x.logo,logoColor:x.logoColor}:a)}));
   setNotice(file?t("تم تحديث صورة التطبيق.","App logo updated."):t("تمت إزالة الصورة.","Logo removed."));
   if(file)setCrop(undefined);
   return true;
  }catch{setError("save");return false;}finally{lock.current=false;setBusy(false);}
 }
 async function copy(value:string){
  try{await navigator.clipboard.writeText(value);setNotice(t("تم النسخ.","Copied."));}
  catch{setNotice(t("اختار النص وانسخه يدويًا.","Select and copy the value manually."));}
 }
 const crumbs=!embedded&&<nav className={styles.crumbs} aria-label={t("مسار الصفحة","Breadcrumb")}><Link href={`/${lang}/settings`}>{t("الإعدادات","Settings")}</Link><RootArrow size={14}/>{list?<span aria-current="page">{t("تطبيقات OAuth","OAuth Apps")}</span>:<Link href={root}>{t("تطبيقات OAuth","OAuth Apps")}</Link>}</nav>;
 const message=<>{error&&<p className={styles.feedback} role="alert"><CircleAlert size={18}/>{withStatus(status,errors[error]??errors.save)}{error==="load"&&<button type="button" className="ac-soft" onClick={()=>void load()}>{t("إعادة المحاولة","Retry")}</button>}</p>}{notice&&<p className={styles.success} role="status">{notice}</p>}</>;
 const add=full?null:<Link className="ac-btn" href={root+"/new"}><Plus size={18}/>{t("تسجيل تطبيق جديد","Register new app")}</Link>;
 const visibleHero=!embedded||!list;
 const header=(icon:ReactNode,title:string,desc:string,actions?:ReactNode)=><header className={styles.workspaceHead}>
  <div className={styles.headMark}>{icon}</div><div className={styles.headText}><h1 dir="auto">{title}</h1><p>{desc}</p></div>{actions&&<div className={styles.headActions}>{actions}</div>}
 </header>;

 if(list)return <div className={styles.workspace}>{crumbs}
  {visibleHero&&header(<Link2/>,t("تطبيقات OAuth","OAuth Apps"),t("خلّي المستخدمين يسجّلوا الدخول لموقعك بحساب عرب كود.","Let users sign in to your site with their Arab Code account."),apps?.own.length?add:undefined)}
  {embedded&&!!apps?.own.length&&!full&&<div className={styles.panelBar}>{add}</div>}
  {message}
  {loading&&<Loading t={t}/>}
  {apps&&<>
   {apps.own.length===0?<section className={styles.empty}>
    <div className={styles.emptyArt} aria-hidden><span/><span/><Link2 size={36}/></div>
    <h2>{t("مفيش تطبيقات OAuth لسه","No OAuth apps yet")}</h2>
    <p>{t("سجّل أول تطبيق وابدأ ربط تسجيل الدخول بعرب كود بخادم موقعك.","Register your first app to add Arab Code sign-in to your website’s backend.")}</p>
    <div className={styles.bar}>{add}<Link href={docs} className="ac-soft"><BookOpen size={17}/>{t("اقرأ دليل الربط","Read the guide")}</Link></div>
   </section>:<section className={styles.panel}>
    <div className={styles.panelBar}><h2>{t("تطبيقاتك","Your apps")}</h2><span className={styles.pill}>{new Intl.NumberFormat(lang).format(apps.own.length)} / {new Intl.NumberFormat(lang).format(oauthAppLimit)}</span></div>
    {full&&<p>{errors.limit_or_forbidden}</p>}
    <ul className={styles.workspaceList}>{apps.own.map(a=><li key={a.id}>
     <OAuthAppLogo name={a.name} logo={a.logo} color={a.logoColor}/>
     <div><Link href={root+"/"+a.id} className={styles.appLink}><bdi>{a.name}</bdi></Link>
      <p dir={a.description?"auto":"ltr"}>{a.description||a.redirect}</p></div>
     <Link className="ac-soft" href={root+"/"+a.id} aria-label={t(`تحرير ${a.name}`,`Edit ${a.name}`)}>{t("تحرير","Edit")}<RootArrow size={15}/></Link>
    </li>)}</ul>
   </section>}
   <section className={styles.panel}>
    <div className={styles.panelBar}><h2>{t("تطبيقات سمحت لها بالدخول","Authorized apps")}</h2><ShieldCheck size={19}/></div>
    {apps.approved.length===0?<p>{t("مفيش تطبيقات مرتبطة بحسابك حاليًا.","No apps currently have access to your account.")}</p>:
     <ul className={styles.workspaceList}>{apps.approved.map(a=><li key={a.id}>
      <OAuthAppLogo name={a.name} logo={a.logo} color={a.logoColor}/><div><strong dir="auto">{a.name}</strong><p dir="ltr">{a.redirect}</p></div>
      {revoke===a.id?<div className={styles.bar}><button className="ac-soft" disabled={busy} onClick={()=>void action({action:"revoke",id:a.id})}>{t("تأكيد الإلغاء","Confirm revocation")}</button><button className="ac-soft" onClick={()=>setRevoke("")}>{t("رجوع","Cancel")}</button></div>:
       <button type="button" className="ac-soft" onClick={()=>setRevoke(a.id)}>{t("إلغاء الوصول","Revoke access")}</button>}
     </li>)}</ul>}
   </section>
   <Link className={styles.guideLink} href={docs}><BookOpen size={18}/>{t("دليل إنشاء وربط تطبيقات OAuth","OAuth setup and integration guide")}<ArrowUpRight size={16}/></Link>
  </>}
 </div>;

 if(create)return <div className={styles.workspace}>{crumbs}
  {header(<Plus/>,t("تسجيل تطبيق OAuth جديد","Register a new OAuth app"),t("بيانات بسيطة عشان تربط موقعك بعرب كود.","Enter the basic details to connect your website to Arab Code."))}
  {message}
  {secret?<section className={styles.panel}><h2 ref={credentialHeading} tabIndex={-1}>{t("تطبيقك جاهز للربط","Your app is ready to connect")}</h2><p>{t("انسخ سر العميل دلوقتي. مش هيظهر تاني بعد ما تسيب الصفحة.","Copy the client secret now. It won’t be shown again after you leave this page.")}</p>
   <Credential label="Client ID" value={secret.id} copy={copy} t={t}/><Credential label="Client Secret" value={secret.secret} copy={copy} t={t}/>
   <div className={styles.bar}><Link className="ac-btn" href={root+"/"+secret.id}>{t("افتح إعدادات التطبيق","Open app settings")}</Link><Link className="ac-soft" href={root}>{t("رجوع للتطبيقات","Back to apps")}</Link></div>
  </section>:loading?<Loading t={t}/>:full?<section className={styles.panel}><h2>{errors.limit_or_forbidden}</h2><Link className="ac-soft" href={root}>{t("رجوع للتطبيقات","Back to apps")}</Link></section>:<AppForm t={t} busy={busy} root={root} submit={fields=>void action({action:"create",...fields})}/>}
 </div>;

 if(!app)return <div className={styles.workspace}>{crumbs}{message}{loading?<Loading t={t}/>:!error&&<p className={styles.panel} role="status">{withStatus(404,errors.not_found)}</p>}<Link className="ac-soft" href={root}>{t("رجوع للتطبيقات","Back to apps")}</Link></div>;
 const tabs=[["general",LayoutGrid,t("عام","General")],["options",SlidersHorizontal,t("ميزات اختيارية","Optional features")],["advanced",Settings2,t("متقدم","Advanced")]] as const;
 return <div className={styles.workspace}>{crumbs}
  {header(<OAuthAppLogo name={app.name} logo={app.logo} color={app.logoColor}/>,app.name,t("إعدادات التطبيق وربطه بعرب كود","Application settings and Arab Code integration"))}
  <nav className={styles.tabs} aria-label={t("أقسام تحرير التطبيق","App settings sections")}>{tabs.map(([id,Icon,title])=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>{setTab(id);window.history.replaceState(null,"","#"+id);setRemove(false);setNotice("");setError("");setStatus(undefined);}}><Icon size={17}/>{title}</button>)}</nav>
  {message}
  {tab==="general"&&<>
   <section className={styles.panel}><div className={styles.panelBar}><h2>{t("هوية التطبيق","App identity")}</h2><ImagePlus size={19}/></div>
    <div className={styles.identity}><OAuthAppLogo name={app.name} logo={app.logo} color={app.logoColor}/><div><p>{t("الصورة بتظهر على شاشة الموافقة. الأفضل صورة مربّعة أقل من ١ ميجابايت.","The logo appears on the consent screen. A square image under 1 MB works best.")}</p>
     <div className={styles.bar}><label className={`ac-soft ${styles.upload}`} aria-disabled={busy}><ImagePlus size={17}/>{app.logo?t("تغيير الصورة","Change logo"):t("رفع صورة","Upload logo")}
      <input type="file" aria-label={t("صورة التطبيق","App logo")} accept="image/png,image/jpeg,image/webp,image/gif" disabled={busy} onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value="";if(f)openCrop(f);}}/></label>
      {app.logo&&<button type="button" className="ac-soft" disabled={busy} onClick={()=>void logo()}>{t("إزالة الصورة","Remove logo")}</button>}</div></div></div>
    {app.logo&&<SavedColor key={app.logo+":"+(app.logoColor||"")} t={t} app={app} busy={busy}
     save={color=>void action({action:"logo_color",id:app.id,color})}/>}
    {crop&&<OAuthLogoCrop file={crop} t={t} initialColor={app.logoColor} busy={busy} close={()=>setCrop(undefined)} save={logo}/>}
   </section>
   <AppForm key={app.id} app={app} t={t} busy={busy} root={root} submit={fields=>void action({action:"update",id:app.id,...fields})}/>
   <section className={styles.panel}><div className={styles.panelBar}><h2>{t("بيانات الربط","Integration credentials")}</h2><KeyRound size={19}/></div>
    <Credential label="Client ID" value={app.id} copy={copy} t={t}/><p>{t("سر العميل بيظهر مرة واحدة عند تسجيل التطبيق.","The client secret is only shown when you register the app.")}</p>
   </section>
  </>}
  {tab==="options"&&<section className={styles.panel}>
   <div className={styles.panelBar}><h2>{t("تفاصيل شاشة الموافقة","Consent screen details")}</h2><Globe2 size={19}/></div>
   <p>{t("اختار هل وصف التطبيق ونطاق موقعه يظهروا للمستخدم. اسم التطبيق وصورته ورابط الرجوع يفضلوا ظاهرين، والأذونات لا تتغير.","Choose whether users see your app description and website domain. The app name, logo, and destination remain visible, and permissions don’t change.")}</p>
   <label className={styles.switchRow}><input type="checkbox" checked={app.showDetails!==0} disabled={busy} onChange={e=>void action({action:"presentation",id:app.id,show:e.currentTarget.checked})}/>{t("عرض الوصف ونطاق الموقع","Show description and website domain")}</label>
   <p>{t("لو لسه مفيش وصف أو رابط موقع، ضيفهم من تبويب «عام».","Add a website or description in General if you haven’t already.")}</p>
  </section>}
  {tab==="advanced"&&<>
   <section className={styles.panel}><div className={styles.panelBar}><h2>{t("إعدادات الربط والأمان","Integration and security")}</h2><CodeXml size={19}/></div>
    <dl className={styles.policy}><dt>{t("طريقة التفويض","Authorization flow")}</dt><dd dir="ltr">Authorization Code · PKCE S256</dd>
     <dt>{t("الصلاحيات المتاحة","Available scopes")}</dt><dd dir="ltr">read:user · user:email · profile</dd>
     <dt>{t("مدة رمز الوصول","Access token lifetime")}</dt><dd>{t("١٥ دقيقة، بدون رمز تجديد","15 minutes, no refresh token")}</dd></dl>
    <Link href={`/${lang}/help/articles/oauth-backend`} className={styles.guideLink}>{t("دليل ربط الباك إند","Read the backend guide")}<ArrowUpRight size={16}/></Link>
   </section>
   <section className={`${styles.panel} ${styles.danger}`}><h2>{t("منطقة الخطر","Danger zone")}</h2><p>{t("حذف التطبيق يلغي وصول كل اللي وافقوا عليه، ومينفعش ترجع عنه.","Deleting the app revokes access for every user and cannot be undone.")}</p>
    {remove?<div className={styles.bar}><button type="button" className="ac-soft" disabled={busy} onClick={()=>void action({action:"delete",id:app.id})}>{t("تأكيد حذف التطبيق نهائيًا","Confirm permanent deletion")}</button><button type="button" className="ac-soft" onClick={()=>setRemove(false)}>{t("إلغاء","Cancel")}</button></div>:
     <button type="button" className="ac-soft" onClick={()=>setRemove(true)}><Trash2 size={17}/>{t("حذف التطبيق","Delete app")}</button>}
   </section>
  </>}
 </div>;
}

function SavedColor({t,app,busy,save}:{t:T;app:App;busy:boolean;save:(color:string)=>void}){
 const saved=appLogoColor(app.logoColor)??defaultLogoColor;
 const [value,setValue]=useState(saved);
 const valid=appLogoColor(value);
 return <div className={styles.savedColor}>
  <OAuthAppLogo name={app.name} logo={app.logo} color={valid??saved}/>
  <LogoColorField t={t} value={value} change={setValue}/>
  <button type="button" className="ac-soft" disabled={busy||!valid||valid===saved} onClick={()=>valid&&save(valid)}>{t("حفظ اللون","Save color")}</button>
 </div>;
}

function Loading({t}:{t:T}){
 return <div className={styles.appSkeleton} role="status" aria-label={t("جارٍ تحميل التطبيقات","Loading apps")}><span/><span/><span/></div>;
}
function Credential({label,value,copy,t}:{label:string;value:string;copy:(s:string)=>void;t:T}){
 return <div className={styles.credential}><label>{label}<input readOnly dir="ltr" value={value} onFocus={e=>e.currentTarget.select()}/></label>
  <button type="button" className="ac-soft" onClick={()=>copy(value)} aria-label={t(`نسخ ${label}`,`Copy ${label}`)}><Copy size={16}/>{t("نسخ","Copy")}</button></div>;
}
function AppForm({app,t,busy,root,submit}:{app?:App;t:T;busy:boolean;root:string;submit:(x:Fields)=>void}){
 const [callback,setCallback]=useState(app?.redirect??"");
 const [confirm,setConfirm]=useState<Fields>();
 function send(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  const f=new FormData(e.currentTarget);
  const fields={name:String(f.get("name")??""),homepage:String(f.get("homepage")??""),redirect:String(f.get("redirect")??""),description:String(f.get("description")??"")};
  if(app && fields.redirect!==app.redirect){setConfirm(fields);return;}
  submit(fields);
 }
 return <form className={`${styles.panel} ${styles.fields}`} onSubmit={send} onChange={()=>{if(confirm)setConfirm(undefined);}}>
  <div className={styles.panelBar}><h2>{t("بيانات التطبيق","Application details")}</h2><LayoutGrid size={19}/></div>
  <label>{t("اسم التطبيق","Application name")} <input name="name" defaultValue={app?.name} minLength={2} maxLength={64} required dir="auto"/><small>{t("الاسم اللي هيشوفه المستخدم عند تسجيل الدخول.","Shown to users when they sign in.")}</small></label>
  <label>{t("رابط الموقع","Homepage URL")} <input name="homepage" defaultValue={app?.homepage} required={!app} type="url" dir="ltr" maxLength={512} placeholder="https://example.com"/><small>{t("رابط الصفحة الرئيسية لتطبيقك، مش رابط الرجوع.","Your app’s homepage, not its callback URL.")}</small></label>
  <label>{t("وصف التطبيق (اختياري)","Description (optional)")} <textarea name="description" defaultValue={app?.description} rows={3} maxLength={320} dir="auto"/><small>{t("عرّف المستخدم بتطبيقك في جملة قصيرة.","Introduce your app in a short sentence.")}</small></label>
  <label>{t("رابط الرجوع","Callback URL")} <input name="redirect" type="url" required maxLength={512} dir="ltr" placeholder="https://example.com/auth/callback" value={callback} onChange={e=>{setCallback(e.target.value);setConfirm(undefined);}}/><small>{t("رابط HTTPS واحد لازم يطابق اللي بيستخدمه الباك إند حرفيًا.","One HTTPS URL. It must exactly match the URL used by your backend.")}</small></label>
  {confirm&&<div className={styles.feedback} role="alert">
   {t("تغيير رابط الرجوع يبطل أكواد التفويض المعلّقة. جهّز الرابط الجديد في الباك إند قبل الحفظ.","Changing the callback invalidates pending authorization codes. Update your backend before saving.")}
   <button type="button" className="ac-soft" disabled={busy} onClick={()=>{submit(confirm);setConfirm(undefined);}}>{t("أكد تغيير الرابط","Confirm callback change")}</button>
  </div>}
  <div className={styles.bar}><button className="ac-btn" disabled={busy}>{busy?t("جارٍ الحفظ…","Saving…"):app?t("احفظ التغييرات","Save changes"):t("سجّل التطبيق","Register application")}</button>
   {!app&&<Link href={root} className="ac-soft">{t("إلغاء","Cancel")}</Link>}</div>
 </form>;
}
