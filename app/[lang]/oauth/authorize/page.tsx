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
  <a className={styles.brand} href={`/${lang}`}>Arab Code</a>
  <h1>{t("تسجيل الدخول بعرب كود","Sign in with Arab Code")}</h1>
  <p><bdi>{input.client.name}</bdi> {t("يطلب إذن تسجيل الدخول.","is requesting sign-in permission.")}</p>
  <dl className={styles.details}><dt>{t("الموقع المستلِم","Destination website")}</dt><dd dir="ltr">{new URL(input.params.redirect_uri).hostname}</dd>
   <dt>{t("البيانات المسموح بها","Data shared")}</dt><dd>{t("معرّف خاص بالتطبيق، واسم العرض واسم المستخدم العامّان.","An app-specific identifier and your public display name and username.")}</dd></dl>
  <p>{t("مش هنشارك بريدك أو كلمة السر. التطبيق لا يقدر ينشر أو يعدّل بحسابك.","Your email and password are not shared. The app cannot publish or edit as you.")}</p>
  {!user?<div className={styles.actions}><a className={styles.primary} href={`/${lang}/login`} target="_blank" rel="noopener noreferrer">{t("سجّل الدخول في تبويب جديد","Log in in a new tab")}</a><a className={styles.secondary} href={`/${lang}/oauth/authorize?${new URLSearchParams(input.params)}`}>{t("متابعة بعد تسجيل الدخول","Continue after signing in")}</a></div>
   :!user.verified || user.id.startsWith("agent:")?<p role="alert">{t("يلزم حساب ببريد موثّق للموافقة.","A verified account is required to authorize.")}</p>
   :<><p>{t("حسابك الحالي:","Current account:")} <strong dir="auto">{user.handle?`@${user.handle}`:user.name}</strong></p>
   <OAuthConsentForm fields={input.params} en={en} host={new URL(input.params.redirect_uri).hostname}/></>}
 </div></main>;
}
