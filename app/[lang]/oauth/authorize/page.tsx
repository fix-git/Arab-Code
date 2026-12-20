import { CircleAlert,Fingerprint,Globe2,Link2,LockKeyhole,ShieldCheck,UserRound } from "lucide-react";
import { notFound } from "next/navigation";
import { currentUser } from "../../../../lib/auth/session";
import { oauthEnabled, validatedOAuthRequest } from "../../../../lib/auth/oauth-provider";
import { configured } from "../../../../lib/auth/oauth";
import { requiresEmailVerification } from "../../../../lib/auth/email-verification";
import { oauthProfile, publicPicture } from "../../../../lib/auth/oauth-profile";
import { Avatar } from "../../../hub/Avatar";
import LoginForm from "../../../login/LoginForm";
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
 if (!user) {
  return <LoginForm error={raw.error==="oauth"} startRegistration={false}
   google={configured("google")} github={configured("github")} verifyEmail={requiresEmailVerification()}
   application={{name:client.name,logo:client.logo,color:client.logo_color,host:destination.hostname,query:new URLSearchParams(fields).toString()}}/>;
 }

 const details=!!client.show_details && !!(client.description||client.homepage);
 const handle=user.handle;
 const profile=await oauthProfile(handle).catch(()=>undefined);
 const displayName=profile?.displayName || (!handle ? user.name : "");
 const account={handle,displayName,avatar:profile?.avatar};

 return <main className={styles.shell} lang={lang} dir={en?"ltr":"rtl"}>
  <div className={styles.frame}>
   {masthead}
   <section className={styles.review} aria-labelledby="oauth-consent-title">
    <header className={styles.request}>
     <div className={styles.identity} aria-hidden="true">
      <img src="/arab-code-email-mark.png" alt="" width="56" height="56"/>
      <span className={styles.connection}><Link2 size={18}/></span>
      <OAuthAppLogo name={client.name} logo={client.logo} color={client.logo_color}/>
     </div>
     <h1 id="oauth-consent-title">{t("السماح لـ","Authorize")} <bdi>{client.name}</bdi>{t(" بتسجيل الدخول؟","?")}</h1>
     <p className={styles.external}>{t("تطبيق خارجي","Third-party app")} · <bdi dir="ltr">{destination.hostname}</bdi></p>
     {details&&<div className={styles.appDetails}>
      {client.description&&<p dir="auto">{client.description}</p>}
      {client.homepage&&<p><bdi dir="ltr">{new URL(client.homepage).hostname}</bdi></p>}
     </div>}
    </header>
    <div className={styles.reviewBody}>
     <div className={styles.account}>
      <Avatar person={account}/>
      <div>
       <strong><bdi>{displayName || (handle ? "@"+handle : t("حساب عرب كود","Arab Code account"))}</bdi></strong>
       {handle && displayName && <small><bdi dir="ltr">@{handle}</bdi></small>}
      </div>
      <span>{t("حسابك","Your account")}</span>
     </div>
     <div className={styles.permissionsTitle}><h2>{t("إيه اللي هيتشارك؟","What will be shared?")}</h2><span>{t("قراءة فقط","Read only")}</span></div>
     <ul className={styles.permissions}>
      <li><UserRound size={18} aria-hidden="true"/><div><strong>{t("الملف العام","Public profile")}</strong><p>{t("اسم العرض واسم المستخدم لو موجودين.","Display name and username, when available.")}</p></div></li>
      <li><Fingerprint size={18} aria-hidden="true"/><div><strong>{t("معرّف خاص بالتطبيق","App-specific ID")}</strong><p>{t("عشان يتعرّف على حسابك لما تدخل تاني.","So the app recognizes you next time.")}</p></div></li>
     </ul>
     {user.verified && !user.id.startsWith("agent:") && publicPicture(account.avatar) &&
      <label className={styles.sharePicture}>
       <input form="oauth-consent" name="picture" value="share" type="checkbox"/>
       {t("مشاركة رابط صورة ملفي العام كمان","Also share my public profile picture URL")}
      </label>}
     <p className={styles.privacy}><LockKeyhole size={17} aria-hidden="true"/><span>{t("بريدك وكلمة سرك مش هيتشاركوا. التطبيق ما يقدرش ينشر أو يعدّل باسمك.","Your email and password stay private. The app can’t publish or edit as you.")}</span></p>
    </div>
    <div className={styles.reviewFooter}>
     <div className={styles.destination}><Globe2 size={18} aria-hidden="true"/><div>
      <small>{t("بعد اختيارك هترجع إلى","After your choice, you’ll return to")}</small>
      <strong dir="ltr">{destination.origin}</strong>
     </div></div>
     {!user.verified || user.id.startsWith("agent:")?<p className={styles.signInNote} role="alert">{t("تحتاج حسابًا ببريد موثّق عشان توافق.","A verified account is required to authorize.")}</p>
      :<OAuthConsentForm fields={fields} en={en} host={destination.hostname}/>}
    </div>
   </section>
   <footer className={styles.footer}>{t("تقدر تلغي الوصول في أي وقت من إعداداتك.","You can revoke access at any time in Settings.")}{" "}
    <a href={`/${lang}/help/articles/oauth-apps`} target="_blank" rel="noopener noreferrer">{t("اعرف أكثر عن ربط الحساب","Learn about connecting your account")}</a>
   </footer>
  </div>
 </main>;
}
