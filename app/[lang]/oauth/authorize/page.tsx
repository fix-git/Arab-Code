import { CircleAlert,Fingerprint,Globe2,LockKeyhole,ShieldCheck,UserRound } from "lucide-react";
import { notFound } from "next/navigation";
import { currentUser } from "../../../../lib/auth/session";
import { oauthEnabled, validatedOAuthRequest } from "../../../../lib/auth/oauth-provider";
import OAuthAppLogo from "../../../hub/OAuthAppLogo";
import OAuthConsentForm from "../../../hub/OAuthConsentForm";
import styles from "../../../oauth-consent.module.css";

export const dynamic = "force-dynamic";
export const metadata = {title:"Authorize app | Arab Code",robots:{index:false,follow:false},referrer:"no-referrer"};
type Props = {params:Promise<{lang:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>};

export default async function Page({params,searchParams}:Props) {
 if(!oauthEnabled())notFound();
 const lang=(await params).lang==="en"?"en":"ar",en=lang==="en";
 const t=(ar:string,english:string)=>en?english:ar;
 const raw=await searchParams,p=new URLSearchParams();
 for(const [name,value] of Object.entries(raw))for(const entry of Array.isArray(value)?value:value===undefined?[]:[value])p.append(name,entry);

 const masthead=<header className={styles.masthead}>
  <a className={styles.brand} dir="ltr" href={`/${lang}`} aria-label="Arab Code">
   <img src="/arab-code-email-mark.png" width="32" height="32" alt=""/><span>Arab code</span>
  </a>
  <span className={styles.flowLabel}><ShieldCheck size={16} aria-hidden="true"/>{t("تسجيل الدخول بعرب كود","Sign in with Arab Code")}</span>
 </header>;
 function problem(title:string,description:string){
  return <main className={styles.shell} lang={lang} dir={en?"ltr":"rtl"}><div className={styles.frame}>
   {masthead}
   <section className={styles.problem}><CircleAlert size={24} aria-hidden="true"/><h1>{title}</h1><p>{description}</p></section>
  </div></main>;
 }

 let input,user;
 try{input=await validatedOAuthRequest(p);if(input)user=await currentUser();}catch{
  return problem(t("تعذّر تحميل طلب الموافقة","Can’t load the authorization request"),t("مفيش بيانات اتشاركت. جرّب تاني بعد شوية.","No data was shared. Try again shortly."));
 }
 if(!input)return problem(t("طلب التطبيق غير صالح","Invalid application request"),t("مفيش بيانات اتشاركت. ارجع للتطبيق وابدأ تسجيل الدخول من جديد.","No data was shared. Go back to the app and restart sign-in."));
 const {client,params:fields}=input, destination=new URL(fields.redirect_uri);
 const details=!!client.show_details && !!(client.description||client.homepage);
 const name=user?.handle?`@${user.handle}`:user?.name;

 return <main className={styles.shell} lang={lang} dir={en?"ltr":"rtl"}>
  <div className={styles.frame}>
   {masthead}
   <div className={styles.layout}>
    <section className={styles.request} aria-labelledby="oauth-consent-title">
     <div className={styles.identity}>
      <OAuthAppLogo name={client.name} logo={client.logo} color={client.logo_color}/>
      <span className={styles.external}>{t("تطبيق خارجي","Third-party app")}</span>
     </div>
     <h1 id="oauth-consent-title">{t("تسجيل الدخول إلى","Sign in to")} <bdi>{client.name}</bdi></h1>
     <p>{t("التطبيق بيطلب استخدام حسابك على عرب كود لتسجيل الدخول. القرار بإيدك.","This app is asking to sign you in with your Arab Code account. You decide whether to allow it.")}</p>
     {details&&<div className={styles.appDetails}>
      {client.description&&<p dir="auto">{client.description}</p>}
      {client.homepage&&<p><bdi dir="ltr">{new URL(client.homepage).hostname}</bdi></p>}
     </div>}
    </section>

    <section className={styles.review} aria-labelledby="oauth-review-title">
     <div className={styles.reviewBody}>
      {name&&<div className={styles.account}><span className={styles.accountMark}><UserRound size={18} aria-hidden="true"/></span>
       <div><small>{t("حساب عرب كود المستخدم","Arab Code account")}</small><strong dir="auto">{name}</strong></div>
      </div>}
      <div className={styles.permissionsTitle}><h2 id="oauth-review-title">{t("إيه اللي هيتشارك؟","What will be shared?")}</h2><span>{t("قراءة فقط","Read only")}</span></div>
      <ul className={styles.permissions}>
       <li><UserRound size={18} aria-hidden="true"/><div><strong>{t("بيانات الملف العام","Public profile")}</strong><p>{t("اسم العرض واسم المستخدم العامّان.","Your public display name and username.")}</p></div></li>
       <li><Fingerprint size={18} aria-hidden="true"/><div><strong>{t("معرّف خاص بالتطبيق","App-specific ID")}</strong><p>{t("عشان يتعرّف على حسابك عند الدخول تاني.","So the app can recognize your account when you sign in again.")}</p></div></li>
      </ul>
      <p className={styles.privacy}><LockKeyhole size={17} aria-hidden="true"/><span>{t("بريدك وكلمة سرك مش هيتشاركوا. التطبيق ما يقدرش ينشر أو يعدّل باسمك.","Your email and password stay private. The app can’t publish or edit as you.")}</span></p>
     </div>
     <div className={styles.reviewFooter}>
      <div className={styles.destination}><Globe2 size={18} aria-hidden="true"/><div>
       <small>{t("هترجع إلى موقع التطبيق بعد اختيارك","Return to the app after choosing")}</small>
       <strong dir="ltr">{destination.origin}</strong>
      </div></div>
      {!user?<><p className={styles.signInNote}>{t("سجّل الدخول أولًا، وبعدها ارجع هنا عشان تختار.","Sign in first, then return here to make your choice.")}</p>
       <div className={styles.buttons}>
        <a className={styles.allow} href={`/${lang}/login`} target="_blank" rel="noopener noreferrer">{t("سجّل الدخول في تبويب جديد","Sign in in a new tab")}</a>
        <a className={styles.deny} href={`/${lang}/oauth/authorize?${new URLSearchParams(fields)}`}>{t("متابعة بعد تسجيل الدخول","Continue after signing in")}</a>
       </div></>
       :!user.verified || user.id.startsWith("agent:")?<p className={styles.signInNote} role="alert">{t("تحتاج حسابًا ببريد موثّق عشان توافق.","A verified account is required to authorize.")}</p>
       :<OAuthConsentForm fields={fields} en={en} host={destination.hostname}/>}
     </div>
    </section>
   </div>
   <footer className={styles.footer}>{t("تقدر تلغي الوصول في أي وقت من إعداداتك.","You can revoke access at any time in Settings.")}{" "}
    <a href={`/${lang}/help/articles/oauth-apps`} target="_blank" rel="noopener noreferrer">{t("اعرف أكثر عن ربط الحساب","Learn about connecting your account")}</a>
   </footer>
  </div>
 </main>;
}
