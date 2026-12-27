"use client";
import { withStatus } from "../../lib/error-status";

import { useEffect, useState } from "react";
import { CircleCheck, Mail, MailWarning, RefreshCw } from "lucide-react";
import { Mark, usePreferences } from "../Preferences";
import styles from "./login.module.css";

const key = "arab-signup-status";
type WaitingInfo = { receipt: string; hint: string; authorization?: string };

export function rememberSignup(receipt: string, email: string, authorization?: string) {
  const [local, host] = email.trim().split("@");
  const hint = host ? local.slice(0, 2) + "•••@" + host : "";
  const info = {receipt,hint,authorization};
  try {
    sessionStorage.setItem(key, JSON.stringify(info));
    return null;
  } catch {
    return info; // Storage disabled. Keep the receipt only in this tab's memory.
  }
}

export function Activated({ en, signedIn, authorization }: { en: boolean; signedIn: boolean; authorization?: string }) {
  const lang = en ? "en" : "ar";
  return <section role="status" className={styles.confirmed}>
    <div className={styles.stamp} aria-hidden="true"><CircleCheck /></div>
    <h1>{en ? "Your account is active" : "تم تفعيل حسابك بنجاح"}</h1>
    <p className={styles.sub}>{signedIn
      ? (en ? "Your email is verified. Welcome to Arab Code!" : "اتأكدنا من بريدك الإلكتروني. أهلًا بيك في عرب كود!")
      : (en ? "Your email is verified. Sign in to continue on this device." : "اتأكدنا من بريدك الإلكتروني. سجّل دخولك للمتابعة على الجهاز ده.")}</p>
    <a className={styles.primary} href={"/" + lang + (authorization ? "/oauth/authorize?" + authorization : signedIn ? "/home" : "/login")}>
      {authorization && signedIn ? (en ? "Review permissions" : "مراجعة الصلاحيات") : signedIn ? (en ? "Continue to Arab Code" : "الدخول إلى عرب كود") : (en ? "Sign in" : "تسجيل الدخول")}
    </a>
  </section>;
}

export default function Waiting({initial}: {initial?: WaitingInfo}) {
  const {lang,en,t} = usePreferences();
  const [status,setStatus]=useState<number>();
  const [state,setState] = useState<"pending"|"expired"|"missing"|"offline"|"limited"|"active">("pending");
  const [signedIn,setSignedIn] = useState(false);
  const [authorization,setAuthorization] = useState<string>();
  const [hint,setHint] = useState("");
  const [revision,recheck] = useState(0);
  const [busy,setBusy] = useState(false);
  useEffect(() => {
    let info = initial;
    if (!info) {
      try { info = JSON.parse(sessionStorage.getItem(key) || "null"); } catch {}
    }
    if (!info || typeof info.receipt !== "string" || !info.receipt) {
      setState("missing");
      return;
    }
    const receipt = info.receipt;
    if (typeof info.authorization === "string") setAuthorization(info.authorization);
    if (typeof info.hint === "string") setHint(info.hint);
    let stopped = false, inFlight = false;
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    async function check() {
      if (stopped || inFlight || document.hidden) return;
      clearTimeout(timer);
      inFlight = true;
      setBusy(true);
      try {
        const response = await fetch("/api/auth/signup-status", {
          method: "POST", cache: "no-store", signal: controller.signal,
          headers: {"Content-Type":"application/json"}, body: JSON.stringify({receipt}),
        });
        if (stopped) return;
        setStatus(response.ok ? undefined : response.status);
        if (response.status === 410 || response.status === 400 || response.status === 429) {
          stopped = true;
          setState(response.status === 429 ? "limited" : response.status === 410 ? "expired" : "missing");
          return;
        }
        if (!response.ok) {setState("offline");return;}
        const result = await response.json();
        if (stopped) return;
        if (result.activated === true) {
          stopped = true;
          setSignedIn(result.signedIn === true);
          setState("active");
        } else setState("pending");
      } catch {
        if (!stopped) {setStatus(undefined);setState("offline");}
      } finally {
        inFlight = false;
        if (!controller.signal.aborted) setBusy(false);
        if (!stopped) timer = setTimeout(check, 12000);
      }
    }
    const signal = typeof BroadcastChannel === "function" ? new BroadcastChannel("arab-activation") : null;
    if (signal) signal.onmessage = () => void check();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    window.addEventListener("pageshow", check);
    void check();
    return () => {
      stopped = true;
      controller.abort();
      clearTimeout(timer);
      signal?.close();
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
      window.removeEventListener("pageshow", check);
    };
  }, [initial,revision]);

  const unavailable = state === "expired" || state === "missing";
  return <div className={styles.page}>
    <header className={styles.bar}>
      <a href={"/"+lang} className={styles.mark} aria-label={t("الرئيسية","Home")}><Mark /></a>
    </header>
    <main className={styles.card+" "+styles.activationCard}>
      {state === "active" ? <Activated en={en} signedIn={signedIn} authorization={authorization} /> : <>
        <div className={styles.stamp} aria-hidden="true">{unavailable ? <MailWarning/> : <Mail/>}</div>
        {unavailable && <strong dir="ltr">{status ?? 400}</strong>}
        <h1>{unavailable
          ? (state === "expired" ? t("انتهت مهلة التفعيل","Activation window expired") : t("لا يوجد طلب تفعيل هنا","No pending signup here"))
          : t("راجع بريدك الإلكتروني","Check your email")}</h1>
        {unavailable ? <p className={styles.sub}>{t("لو فعّلت الحساب، سجّل دخولك. لو ما زلت محتاج رابط، ابدأ التسجيل من جديد.","If you activated your account, sign in. To get a new link, start registration again.")}</p>
          : <>
            {hint && <p className={styles.emailHint} dir="ltr">{hint}</p>}
            <p className={styles.sub}>{t("افتح رسالة عرب كود واضغط «تأكيد البريد الإلكتروني»، وبعدين اكتب كلمة المرور اللي اخترتها وقت التسجيل.","Open the Arab Code email, select “Confirm email” and enter the password you chose at signup.")}</p>
            <div role="status" className={styles.progress}>
              <span aria-hidden="true"/>
              {state === "offline" ? withStatus(status,t("تعذّر التحقق. هنحاول تاني تلقائيًا.","Could not check activation. Retrying automatically."))
                : state === "limited" ? withStatus(status,t("محاولات كتير. راجع بريدك أو سجّل دخولك بعد التفعيل.","Too many checks. Sign in after activation."))
                : t("في انتظار تأكيد البريد","Waiting for confirmation")}
            </div>
            <p className={styles.fine}>{t("الرابط صالح لمدة ٣٠ دقيقة. لو عندك حساب بالفعل، سجّل الدخول بالطريقة اللي استخدمتها قبل كده.","The link lasts 30 minutes. If you already have an account, sign in with your original sign-in method.")}</p>
            {state !== "limited" && <button className={styles.primary} disabled={busy} type="button" onClick={()=>recheck(n=>n+1)}>
              <RefreshCw aria-hidden="true"/>{busy ? t("بنتحقق…","Checking…") : t("تحقّق من التفعيل","Check activation")}
            </button>}
          </>}
        <div className={styles.switcher}>
          <a className={styles.link} href={`/${lang}/signup${authorization ? "?authorization=" + encodeURIComponent(authorization) : ""}`}>{t("إعادة التسجيل","Start over")}</a>
          {" · "}<a className={styles.link} href={"/"+lang+"/login"}>{t("تسجيل الدخول","Sign in")}</a>
        </div>
      </>}
    </main>
  </div>;
}
