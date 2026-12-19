"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { Mark,usePreferences } from "../Preferences";
import LoadingMark from "../LoadingMark";
import { PasswordField } from "./PasswordField";
import Turnstile,{turnstileEnabled} from "./Turnstile";
import styles from "./login.module.css";

export default function ResetPasswordForm(){
  const {lang,en,t}=usePreferences();
  const [email,setEmail]=useState("");
  const [stage,setStage]=useState<"email"|"code"|"done">("email");
  const [feedback,setFeedback]=useState("");
  const [busy,setBusy]=useState(false);
  const [cooldown,setCooldown]=useState(0);
  const [turnstileToken,setTurnstileToken]=useState("");
  const [challengeRound,nextChallenge]=useState(0);
  async function request(){
    if(busy)return;
    if(turnstileEnabled&&!turnstileToken){setFeedback(t("كمّل التحقق الأول.","Complete verification first."));return;}
    setBusy(true);setFeedback("");
    try {
      const r=await fetch("/api/auth/reset-request",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,lang,turnstileToken})});
      if(r.status===400 && (await r.json().catch(()=>({}))).error==="captcha"){
        setFeedback(t("أعد التحقق وحاول تاني.","Complete verification again and retry."));return;
      }
      if(r.status!==202)throw Error();
      setStage("code");setCooldown(Date.now()+300000);
      setFeedback(t("لو البريد مرتبط بحساب مؤهّل، هيوصلك كود من ٨ أرقام. راجع الرسائل غير المرغوب فيها كمان.","If the address is eligible, an 8-digit code will arrive by email. Check your spam folder too."));
    }catch{setFeedback(t("ماقدرناش نكمّل الطلب. راجع البريد وحاول تاني.","We couldn't complete the request. Check the email and try again."));}
    finally{setBusy(false);if(turnstileEnabled){setTurnstileToken("");nextChallenge(n=>n+1);}}
  }
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(stage==="email"){await request();return;}
    if(busy||stage!=="code")return;
    const fields=new FormData(e.currentTarget);
    const password=fields.get("password");
    if(password!==fields.get("confirm")){
      setFeedback(t("كلمتا المرور مش متطابقين.","The passwords don't match."));return;
    }
    const code=String(fields.get("code")??"").trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-0x660)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-0x6f0));
    setBusy(true);setFeedback("");
    try{
      const r=await fetch("/api/auth/reset-password",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,code,password})});
      const data=await r.json();
      if(r.ok){setStage("done");return;}
      if(data.error==="limit"){setFeedback(t("محاولات كتير. جرّب تاني بعد ١٥ دقيقة.","Too many attempts. Try again in 15 minutes."));return;}
      if(data.error==="invalid_code"){setFeedback(t("الكود غير صحيح أو انتهت صلاحيته. استخدم أحدث كود أو اطلب واحد جديد.","The code is invalid or expired. Use the newest code or request another."));return;}
      if(data.error==="invalid"){setFeedback(t("اتأكد من الكود وكلمة مرور من ١٥ حرف على الأقل.","Check the code and use a password with at least 15 characters."));return;}
      throw Error();
    }catch{setFeedback(t("الخدمة مش متاحة دلوقتي. جرّب تاني.","Recovery is temporarily unavailable. Try again."));}
    finally{setBusy(false);}
  }
  return <div lang={lang} dir={en?"ltr":"rtl"} className={styles.page}>
    <LoadingMark en={en}/>
    <div className={styles.bar}><Link href={"/"+lang} aria-label={t("الرئيسية","Home")} className={styles.mark}><Mark/></Link></div>
    <main className={styles.card}>
      <h1>{t("إعادة تعيين كلمة المرور","Reset password")}</h1>
      {stage==="done"?<>
        <p className={styles.sub}>{t("اتغيّرت كلمة المرور واتقفلت الجلسات القديمة. سجّل دخولك بكلمة المرور الجديدة.","Your password was changed and old sessions were signed out. Sign in with your new password.")}</p>
        <Link href={"/"+lang+"/login"} className={styles.link}>{t("تسجيل الدخول","Log in")}</Link>
      </>:<>
        <p className={styles.sub}>{stage==="email"?t("اكتب بريد حسابك. لو بتدخل باستخدام Google أو GitHub، غيّر كلمة المرور من عندهم.","Enter your account email. If you sign in through Google or GitHub, reset your password there."):t("أدخل أحدث كود وصلك. الكود صالح لمدة ١٠ دقايق.","Enter the newest code you received. It expires after 10 minutes.")}</p>
        <form onSubmit={submit} aria-busy={busy}>
          <div className={styles.field}>
            <label htmlFor="recovery-email">{t("البريد الإلكتروني","Email")}</label>
            <input id="recovery-email" required type="email" dir="ltr" autoComplete="email" maxLength={254} value={email} readOnly={stage==="code"} onChange={e=>setEmail(e.target.value)}/>
          </div>
          {stage==="code"&&<>
            <div className={styles.field}><label htmlFor="recovery-code">{t("كود التحقق","Verification code")}</label>
              <input id="recovery-code" name="code" autoComplete="one-time-code" inputMode="numeric" dir="ltr" maxLength={8} minLength={8} required/>
            </div>
            <PasswordField id="recovery-new" name="password" label={t("كلمة المرور الجديدة","New password")} en={en} register/>
            <PasswordField id="recovery-confirm" name="confirm" label={t("تأكيد كلمة المرور","Confirm password")} en={en} register/>
          </>}
          {stage==="email"&&<Turnstile key={challengeRound} action="reset_password" en={en} onToken={setTurnstileToken}/>}
          <button type="submit" disabled={busy||(stage==="email"&&turnstileEnabled&&!turnstileToken)} className={styles.primary}>{busy?t("جارٍ المتابعة…","Please wait…"):stage==="email"?t("اطلب الكود","Request code"):t("حفظ كلمة المرور","Save password")}</button>
        </form>
        <div role="status" className={styles.notice}>{feedback}</div>
        {stage==="code"&&<div className={styles.switcher}>
          <button type="button" className={styles.link} disabled={busy} onClick={()=>{if(Date.now()<cooldown){setFeedback(t("استنى ٥ دقايق بين كل طلب والتاني — الكود القديم بيبطل لما يتبعت كود جديد.","Wait 5 minutes between requests — a new code invalidates the previous one."));return;}if(turnstileEnabled){setStage("email");setFeedback(t("أعد التحقق لإرسال كود جديد.","Complete verification to request a new code."));}else void request();}}>{t("إعادة إرسال الكود","Resend code")}</button>{" · "}
          <button type="button" className={styles.link} disabled={busy} onClick={()=>{setStage("email");setFeedback("");}}>{t("تغيير البريد","Change email")}</button>
        </div>}
        <div className={styles.switcher}><Link href={"/"+lang+"/login"} className={styles.link}>{t("رجوع لتسجيل الدخول","Back to login")}</Link></div>
      </>}
    </main>
  </div>;
}
