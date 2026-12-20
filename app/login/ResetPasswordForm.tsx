"use client";
import { withStatus } from "../../lib/error-status";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Mark,usePreferences } from "../Preferences";
import LoadingMark from "../LoadingMark";
import { PasswordField } from "./PasswordField";
import Turnstile,{turnstileEnabled} from "./Turnstile";
import styles from "./login.module.css";

export default function ResetPasswordForm(){
  const {lang,en,t}=usePreferences();
  const [email,setEmail]=useState("");
  const [stage,setStage]=useState<"email"|"code"|"done">("email");
  const [status,setStatus]=useState<number>();
  const [feedback,setFeedback]=useState("");
  const [busy,setBusy]=useState(false);
  const [remaining,setRemaining]=useState(0);
  const [cooldown,setCooldown]=useState({address:"",until:0});
  const address=email.trim().toLowerCase();
  const waiting=cooldown.address===address && remaining>0;
  useEffect(()=>{
    if (!cooldown.until) return;
    const tick=()=>{
      const left=Math.max(0,Math.ceil((cooldown.until-Date.now())/1000));
      setRemaining(left);
      if (!left) clearInterval(timer);
    };
    const timer=setInterval(tick,500);
    tick();
    return ()=>clearInterval(timer);
  },[cooldown]);
  const waitLabel=t("إعادة الإرسال بعد "+remaining.toLocaleString("ar-EG")+" ث","Resend in "+remaining+"s");
  const [turnstileToken,setTurnstileToken]=useState("");
  const [challengeRound,nextChallenge]=useState(0);
  async function request(){
    if(busy||waiting)return;
    setStatus(undefined);
    if(turnstileEnabled&&!turnstileToken){setFeedback(t("كمّل التحقق الأول.","Complete verification first."));return;}
    setBusy(true);setFeedback("");
    try {
      const r=await fetch("/api/auth/reset-request",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,lang,turnstileToken})});
      if(!r.ok)setStatus(r.status);
      if(r.status===400 && (await r.json().catch(()=>({}))).error==="captcha"){
        setFeedback(t("أعد التحقق وحاول تاني.","Complete verification again and retry."));return;
      }
      if(r.status!==202 && r.status!==429)throw Error();
      const seconds=Number(r.headers.get("retry-after")) || (r.status===429?900:60);
      setRemaining(seconds);
      setCooldown({address,until:Date.now()+seconds*1000});
      setStage("code");
      if(r.status===429){
        setFeedback(t("وصلت لحد طلبات الإرسال. لو عندك كود صالح تقدر تستخدمه دلوقتي.","Request limit reached. You can still use a valid code."));
        return;
      }
      setFeedback(t("الكود للحسابات المفعّلة بالبريد وكلمة المرور فقط. راجع الرسائل غير المرغوب فيها. لو سجلت بجوجل أو GitHub، استخدم نفس الطريقة للدخول.","Only verified email and password accounts receive codes. Check spam. If you joined with Google or GitHub, sign in with that provider."));
    }catch{setFeedback(t("ماقدرناش نكمّل الطلب. راجع البريد وحاول تاني.","We couldn't complete the request. Check the email and try again."));}
    finally{setBusy(false);if(turnstileEnabled){setTurnstileToken("");nextChallenge(n=>n+1);}}
  }
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(stage==="email"){await request();return;}
    if(busy||stage!=="code")return;
    setStatus(undefined);
    const fields=new FormData(e.currentTarget);
    const password=fields.get("password");
    if(password!==fields.get("confirm")){
      setFeedback(t("كلمتا المرور مش متطابقين.","The passwords don't match."));return;
    }
    const code=String(fields.get("code")??"").trim().replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-0x660)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-0x6f0));
    setBusy(true);setFeedback("");
    try{
      const r=await fetch("/api/auth/reset-password",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({email,code,password})});
      if(!r.ok)setStatus(r.status);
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
            <input id="recovery-email" required type="email" dir="ltr" autoComplete="email" maxLength={254} value={email} readOnly={stage==="code"||busy} onChange={e=>setEmail(e.target.value)}/>
          </div>
          {stage==="code"&&<>
            <div className={styles.field}><label htmlFor="recovery-code">{t("كود التحقق","Verification code")}</label>
              <input id="recovery-code" name="code" autoComplete="one-time-code" inputMode="numeric" dir="ltr" maxLength={8} minLength={8} required/>
            </div>
            <PasswordField id="recovery-new" name="password" label={t("كلمة المرور الجديدة","New password")} en={en} register/>
            <PasswordField id="recovery-confirm" name="confirm" label={t("تأكيد كلمة المرور","Confirm password")} en={en} register/>
          </>}
          {stage==="email"&&<Turnstile key={challengeRound} action="reset_password" en={en} onToken={setTurnstileToken}/>}
          <button type="submit" disabled={busy||(stage==="email"&&(waiting||(turnstileEnabled&&!turnstileToken)))} className={styles.primary}>{busy?t("جارٍ المتابعة…","Please wait…"):stage==="email"?(waiting?waitLabel:t("اطلب الكود","Request code")):t("حفظ كلمة المرور","Save password")}</button>
        </form>
        <div role="status" className={styles.notice}>{withStatus(status,feedback)}</div>
        {stage==="code"&&<div className={styles.switcher}>
          <button type="button" className={styles.link} disabled={busy||waiting} onClick={()=>{
            if(turnstileEnabled){
              setStage("email");setStatus(undefined);
              setFeedback(t("أعد التحقق لإرسال كود جديد.","Complete verification to request a new code."));
            }else void request();
          }}>{waiting?waitLabel:t("إعادة إرسال الكود","Resend code")}</button>{" · "}
          <button type="button" className={styles.link} disabled={busy} onClick={()=>{setStage("email");setStatus(undefined);setFeedback("");}}>{t("تغيير البريد","Change email")}</button>
        </div>}
        <div className={styles.switcher}><Link href={"/"+lang+"/login"} className={styles.link}>{t("رجوع لتسجيل الدخول","Back to login")}</Link></div>
      </>}
    </main>
  </div>;
}
