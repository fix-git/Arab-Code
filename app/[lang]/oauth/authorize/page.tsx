import OAuthAppLogo from "../../../hub/OAuthAppLogo";
import OAuthConsentForm from "../../../hub/OAuthConsentForm";
import { notFound } from "next/navigation";
import { currentUser } from "../../../../lib/auth/session";
import { oauthEnabled, validatedOAuthRequest } from "../../../../lib/auth/oauth-provider";
import styles from "../../../oauth-provider.module.css";
export const dynamic="force-dynamic";
export const metadata={title:"Authorize app | Arab Code",robots:{index:false,follow:false},referrer:"no-referrer"};
type Props={params:Promise<{lang:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>};
export default async function Page({params,searchParams}:Props) {
 if(!oauthEnabled())notFound();
 const en=(await params).lang==="en", lang=en?"en":"ar", t=(ar:string,english:string)=>en?english:ar;
 const raw=await searchParams,p=new URLSearchParams();
 for(const [name,value] of Object.entries(raw))for(const entry of Array.isArray(value)?value:value===undefined?[]:[value])p.append(name,entry);
 let input,user;
 try{input=await validatedOAuthRequest(p);if(input)user=await currentUser();}catch{
   return <main className={styles.wrap}><div className={styles.card}><h1>{t("تعذّر تحميل الطلب","Request unavailable")}</h1><p>{t("جرّب تاني بعد شوية.","Please try again shortly.")}</p></div></main>;
 }
 if(!input)return <main className={styles.wrap}><div className={styles.card}><h1>{t("طلب تطبيق غير صالح","Invalid application request")}</h1><p>{t("تواصل مع مطوّر التطبيق. لم تتم مشاركة أي بيانات.","Contact the application developer. No data was shared.")}</p></div></main>;
 return <main className={styles.wrap} lang={lang} dir={en?"ltr":"rtl"}><div className={styles.card}>
  <header className={styles.consentHeader}>
   <div className={styles.connection} aria-hidden="true">
    <OAuthAppLogo name={input.client.name} logo={input.client.logo} color={input.client.logo_color}/>
    <span className={styles.connectionLine}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.6l-1.7 1.7"/><path d="M14 11a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.6l1.7-1.7"/></svg></span>
    <span className={`${styles.appLogo} ${styles.platformLogo}`}><img src="/arab-code-email-mark.png" width="80" height="80" alt=""/></span>
   </div>
   <h1>{t("السماح لتطبيق","Authorize")} <bdi>{input.client.name}</bdi></h1>
   <p>{t("سجّل الدخول بعرب كود لتطبيق خارجي","Sign in to a third-party app with Arab Code")}</p>
  </header>
  <p><bdi>{input.client.name}</bdi> {t("يطلب إذن تسجيل الدخول.","is requesting sign-in permission.")}</p>
  {!!input.client.show_details && (input.client.description || input.client.homepage) && <aside className={styles.appSummary}>
   {input.client.description && <p dir="auto">{input.client.description}</p>}
   {input.client.homepage && <p>{t("موقع التطبيق:", "App website:")} <bdi dir="ltr">{new URL(input.client.homepage).hostname}</bdi></p>}
  </aside>}
  <dl className={styles.details}><dt>{t("الموقع المستلِم","Destination website")}</dt><dd dir="ltr">{new URL(input.params.redirect_uri).hostname}</dd>
   <dt>{t("البيانات المسموح بها","Data shared")}</dt><dd>{t("معرّف خاص بالتطبيق، واسم العرض واسم المستخدم العامّان.","An app-specific identifier and your public display name and username.")}</dd></dl>
  <p>{t("مش هنشارك بريدك أو كلمة السر. التطبيق لا يقدر ينشر أو يعدّل بحسابك.","Your email and password are not shared. The app cannot publish or edit as you.")}</p>
  {!user?<div className={styles.actions}><a className={styles.primary} href={`/${lang}/login`} target="_blank" rel="noopener noreferrer">{t("سجّل الدخول في تبويب جديد","Log in in a new tab")}</a><a className={styles.secondary} href={`/${lang}/oauth/authorize?${new URLSearchParams(input.params)}`}>{t("متابعة بعد تسجيل الدخول","Continue after signing in")}</a></div>
   :!user.verified || user.id.startsWith("agent:")?<p role="alert">{t("يلزم حساب ببريد موثّق للموافقة.","A verified account is required to authorize.")}</p>
   :<><p>{t("حسابك الحالي:","Current account:")} <strong dir="auto">{user.handle?`@${user.handle}`:user.name}</strong></p>
   <OAuthConsentForm fields={input.params} en={en} host={new URL(input.params.redirect_uri).hostname}/></>}
 </div></main>;
}
