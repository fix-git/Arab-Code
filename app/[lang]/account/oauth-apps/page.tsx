import { notFound,redirect } from "next/navigation";
import { currentUser } from "../../../../lib/auth/session";
import { oauthEnabled } from "../../../../lib/auth/oauth-provider";
import OAuthApps from "../../../hub/OAuthApps";
import styles from "../../../oauth-provider.module.css";
export const dynamic="force-dynamic";
export const metadata={title:"OAuth Apps | Arab Code",robots:{index:false,follow:false},referrer:"no-referrer"};
export default async function Page({params}:{params:Promise<{lang:string}>}) {
 if(!oauthEnabled())notFound();
 const en=(await params).lang==="en", lang=en?"en":"ar";
 const user=await currentUser().catch(()=>undefined);
 if(user===null)redirect(`/${lang}/login`);
 return <main className={styles.wrap} lang={lang} dir={en?"ltr":"rtl"}>
  <a className={styles.back} href={`/${lang}/settings#oauth-apps`}>{en?"Back to account settings":"رجوع لإعدادات الحساب"}</a>
  <section className={styles.card}>
  <h1>{en?"OAuth Apps":"تطبيقات OAuth"}</h1>
  <p>{en?"Add Sign in with Arab Code to your server-side app, or review the apps you’ve authorized.":"ضيف «تسجيل الدخول بعرب كود» لتطبيقك، أو راجع التطبيقات اللي وافقت عليها."}</p>
  {user?.verified && !user.id.startsWith("agent:")?<OAuthApps en={en}/>:<p role="alert">{user?(en?"A verified account is required.":"يلزم حساب ببريد موثّق."):(en?"Could not load your account.":"تعذّر تحميل الحساب.")}</p>}
  </section>
 </main>;
}
