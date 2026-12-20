import { Ban,ChevronDown,CircleAlert,Clock3,Link2,ShieldCheck,UserRound,UsersRound } from "lucide-react";
import { notFound } from "next/navigation";
import { currentUser, sessionDigest } from "../../../../lib/auth/session";
import { consentProof, oauthEnabled, permissions, validatedOAuthRequest } from "../../../../lib/auth/oauth-provider";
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

function createdAgo(seconds:number, lang:"ar"|"en") {
 const days=Math.max(0, Math.floor((Date.now()/1000-seconds)/86400));
 if(days===0)return lang==="en"?"Created less than a day ago":"أُنشئ منذ أقل من يوم";
 const unit=days>=365?"year":days>=31?"month":"day";
 const amount=unit==="year"?Math.floor(days/365):unit==="month"?Math.floor(days/30):days;
 const age=new Intl.RelativeTimeFormat(lang).format(-amount,unit);
 return (lang==="en"?"Created ":"أُنشئ ")+age;
}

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
 try{input=await validatedOAuthRequest(p,true);if(input)user=await currentUser();}catch{
  return problem(t("تعذّر تحميل طلب الموافقة","Can’t load the authorization request"),t("مفيش بيانات اتشاركت. جرّب تاني بعد شوية.","No data was shared. Try again shortly."));
 }
 if(!input)return problem(t("طلب التطبيق غير صالح","Invalid application request"),t("مفيش بيانات اتشاركت. ارجع للتطبيق وابدأ تسجيل الدخول من جديد.","No data was shared. Go back to the app and restart sign-in."));
 const {client,params:fields}=input, destination=new URL(fields.redirect_uri);
 if (!user) {
  return <LoginForm error={raw.error==="oauth"} startRegistration={false}
   google={configured("google")} github={configured("github")} verifyEmail={requiresEmailVerification()}
   application={{name:client.name,logo:client.logo,color:client.logo_color,host:destination.hostname,query:new URLSearchParams(fields).toString()}}/>;
 }

 const rights=permissions(fields.scope);
 const details=!!client.show_details && !!(client.description||client.homepage);
 const handle=user.handle;
 const [profile,session]=await Promise.all([oauthProfile(handle).catch(()=>undefined),sessionDigest()]);
 const displayName=profile?.displayName || (!handle ? user.name : "");
 const account={handle,displayName,avatar:profile?.avatar};
 const canApprove=session && user.verified && !user.id.startsWith("agent:");
 const owner=client.owner_handle ? "@"+client.owner_handle : client.owner_name;
 const summary=[
  rights.email && t("البريد الإلكتروني","Email address"),
  rights.profile && t("بيانات الملف الشخصي","Profile information"),
 ].filter(Boolean).join(en?" and ":" و");
 const users=client.active_users;

 return <main className={styles.shell} lang={lang} dir={en?"ltr":"rtl"}>
  <div className={styles.frame}>
   <header className={styles.request}>
    <div className={styles.identity}>
     <img src="/arab-code-email-mark.png" alt="Arab Code" width="60" height="60"/>
     <span className={styles.connection} aria-hidden="true"><Link2/></span>
     <OAuthAppLogo name={client.name} logo={client.logo} color={client.logo_color}/>
    </div>
    <h1 id="oauth-consent-title">{t("السماح لتطبيق","Authorize")} <bdi>{client.name}</bdi></h1>
   </header>

   <section className={styles.review} aria-labelledby="oauth-consent-title">
    <div className={styles.reviewBody}>
     <div className={styles.account}>
      <Avatar person={account}/>
      <div>
       <strong><bdi>{client.name}</bdi></strong>
       {owner && <> {t("من","by")} <bdi className={styles.owner}>{owner}</bdi></>}
       <p>{t("بيطلب الوصول لحسابك","wants to access your account")} <bdi>{displayName}</bdi>{" "}
        {handle && <bdi dir="ltr">@{handle}</bdi>}</p>
      </div>
     </div>
     <details className={styles.permissions}>
      <summary>
       <UserRound aria-hidden="true"/>
       <span>{t("البيانات الشخصية","Personal user data")}
        <small>{summary} {t("(قراءة فقط)","(read-only)")}</small>
       </span>
       <ChevronDown className={styles.chevron} aria-hidden="true"/>
      </summary>
      <div className={styles.expanded}>
       {rights.email && <p>{t("عنوان بريدك الأساسي الموثّق وحالة توثيقه.","Your primary verified email address and verification status.")}</p>}
       {rights.profile && <p>{rights.picture
        ? t("اسم العرض واسم المستخدم وصورة الملف العام لو متاحة.","Public display name, username and profile picture when available.")
        : t("اسم العرض واسم المستخدم العامّان لو متاحين.","Public display name and username when available.")}</p>}
       <p>{t("معرّف خاص بالتطبيق عشان يتعرّف عليك لما ترجع.","An ID unique to this app so it can recognize you next time.")}</p>
       {canApprove && rights.profile && !rights.picture && publicPicture(account.avatar) &&
        <label className={styles.sharePicture}>
         <input form="oauth-consent" name="picture" value="share" type="checkbox"/>
         {t("مشاركة رابط صورتي العامة كمان","Also share my public profile picture URL")}
        </label>}
      </div>
     </details>
    </div>
    <div className={styles.reviewFooter}>
     {canApprove && session
      ? <OAuthConsentForm fields={{...fields,approval:consentProof(session,fields,client.name)}} en={en} host={destination.hostname} name={client.name}/>
      : <p className={styles.signInNote} role="alert">{t("محتاج حساب ببريد موثّق عشان توافق.","A verified account is required to authorize.")}</p>}
     <p className={styles.destination}>{t("بعد اختيارك هترجع إلى","You’ll be redirected to")}
      <strong dir="ltr">{destination.origin}</strong>
     </p>
    </div>
   </section>

   <aside className={styles.facts} aria-label={t("عن التطبيق","About the app")}>
    <p><Ban aria-hidden="true"/>{t("تطبيق خارجي لا تملكه أو تديره عرب كود","Not owned or operated by Arab Code")}</p>
    <p><Clock3 aria-hidden="true"/><time dateTime={new Date(client.created_at*1000).toISOString()}>{createdAgo(client.created_at,lang)}</time></p>
    {users!=null && <p><UsersRound aria-hidden="true"/>{users<10
      ? t("أقل من ١٠ مستخدمين على عرب كود","Fewer than 10 Arab Code users")
      : t("عدد الحسابات المرتبطة على عرب كود ","Linked Arab Code accounts ")+users.toLocaleString(lang)}</p>}
    {details&&<details className={styles.appDetails}>
     <summary>{t("وصف التطبيق وموقعه","App details")}<ChevronDown className={styles.chevron} aria-hidden="true"/></summary>
     {client.description&&<p dir="auto">{client.description}</p>}
     {client.homepage&&<p><bdi dir="ltr">{new URL(client.homepage).hostname}</bdi></p>}
    </details>}
   </aside>
   <footer className={styles.footer}>
    <a href={`/${lang}/help/articles/oauth-apps`} target="_blank" rel="noopener noreferrer">{t("اعرف أكتر عن OAuth","Learn more about OAuth")}</a>
   </footer>
  </div>
 </main>;
}
