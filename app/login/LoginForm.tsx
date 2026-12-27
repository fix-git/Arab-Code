"use client";
import { withStatus } from "../../lib/error-status";
import { supportAddress } from "../../lib/support-mail";
import OAuthAppLogo from "../hub/OAuthAppLogo";
import Waiting, { rememberSignup } from "./Waiting";
import LoadingMark from "../LoadingMark";
import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { ChevronDown } from "lucide-react";
import { PasswordField } from "./PasswordField";
import Turnstile,{turnstileEnabled} from "./Turnstile";
import { Mark, usePreferences } from "../Preferences";
import { Discord, GitHub, Google, VanitasX, Vercel } from "./Providers";
import styles from "./login.module.css";

// Only the initial server render and hydration need the logo overlay.
const subscribeHydration = () => () => {};
const onClient = () => true;
const onServer = () => false;

type Notice =
  | "invalid" | "mismatch" | "credentials" | "provider" | "oauth"
  | "existing" | "limit" | "unavailable" | "username_taken"
  | "service" | "captcha";

export default function LoginForm({
  linkOffer = false, error, google, github, vanitasx, discord, vercel,
  verifyEmail, startRegistration, application,
}: {
  linkOffer?: boolean;
  error: boolean | "existing";
  google: boolean;
  github: boolean;
  vanitasx: boolean;
  discord: boolean;
  vercel: boolean;
  verifyEmail: boolean;
  startRegistration: boolean;
  application?: {name:string; logo:string|null; color:string|null; host:string; query:string};
}) {
  const { lang, en, t } = usePreferences();
  const hydrated = useSyncExternalStore(subscribeHydration, onClient, onServer);
  const [pending,setPending] = useState<ReturnType<typeof rememberSignup>>(null);
  const [register, setRegister] = useState(startRegistration);
  const [showEmailSignup, setShowEmailSignup] = useState(false);
  const [emailStep, setEmailStep] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [linkVanitas, setLinkVanitas] = useState(false);
  const [status,setStatus] = useState<number>();
  const [notice, showNotice] = useState<Notice | null>(linkOffer ? null : error === "existing" ? "existing" : error ? "oauth" : null);
  function setNotice(next: Notice | null, code?: number) {
    setStatus(code);
    showNotice(next);
  }
  const [busy, setBusy] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState("");
  const [challengeRound,nextChallenge]=useState(0);
  const heading = register
    ? t("إنشاء حساب في Arab Code", "Create your Arab Code account")
    : t("تسجيل الدخول إلى Arab Code", "Log in to Arab Code");
  useEffect(() => { document.title = heading; }, [heading]);
  useEffect(() => {
    if (emailStep) document.getElementById("login-password")?.focus();
  }, [emailStep]);
  const messages: Record<Notice, string> = {
    captcha: t("أعد التحقق قبل تسجيل الحساب.","Complete the verification again to register."),
    mismatch: t("كلمتا المرور غير متطابقتين.", "The passwords do not match."),
    invalid: t("راجع البريد واسم المستخدم وكلمة المرور. الاسم من ٣ إلى ٣٢ حرفًا أو رقمًا أو شرطة، وكلمة المرور ١٥ حرفًا على الأقل.", "Check your email, username (3–32 letters, numbers, hyphens or underscores) and password (15 or more characters)."),
    credentials: t("بيانات الدخول غير صحيحة.", "Incorrect sign-in details."),
    username_taken: t("اسم المستخدم مستخدم بالفعل. اختار اسم تاني.", "That username is taken. Choose another one."),
    unavailable: t("تعذّر إنشاء الحساب بهذه البيانات. جرّب اسمًا مختلفًا أو سجّل الدخول.", "Unable to register with these details. Try another username or log in."),
    limit: t("محاولات كثيرة. حاول مرة أخرى بعد ١٥ دقيقة.", "Too many attempts. Try again in 15 minutes."),
    provider: t("طريقة الدخول هذه غير مفعّلة بعد. يمكنك استخدام البريد الإلكتروني.", "This provider is not configured yet. You can use email instead."),
    existing: t("البريد ده مرتبط بحساب موجود. سجّل الدخول بالطريقة اللي استخدمتها قبل كده.", "This email already belongs to an account. Sign in with your original sign-in method."),
    oauth: t("لم يكتمل تسجيل الدخول. تأكد من توثيق بريدك لدى المزوّد، ثم حاول مجددًا.", "Sign-in was not completed. Check that your provider email is verified and try again."),
    service: t("الخدمة غير متاحة مؤقتًا. حاول لاحقًا.", "Service temporarily unavailable. Try again later."),
  };
  async function send(action: string, body: Record<string, string>) {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch("/api/auth/" + action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, lang, linkVanitas: linkOffer && linkVanitas && !register,
          authorization: action.startsWith("start/") ? application?.query : undefined }),
      });
      const data = await res.json().catch(() => null);
      if (!data) { setNotice("service",res.status);setBusy(false);return; }
      if (res.status === 403 && data.appealOnly === true) {
        window.location.replace("/" + lang + "/appeals");
        return;
      }
      if (!res.ok) {
        setNotice(Object.hasOwn(messages, data.error) ? data.error : "service",res.status);
        setBusy(false);
        return;
      }
      if (data.verifyEmail) {
        const fallback = rememberSignup(data.receipt,body.email,application?.query);
        if (fallback) setPending(fallback);
        else window.location.replace("/"+lang+"/check-email");
        return;
      }
      if (action.startsWith("start/")) {
        let target: URL | null = null;
        try { target = new URL(data.url); } catch {}
        if (!target || target.protocol !== "https:" ||
            !["accounts.google.com", "github.com", "vanitasx.com", "discord.com", "vercel.com"].includes(target.hostname)) {
          setNotice("service"); setBusy(false); return;
        }
        window.location.assign(target.href);
      } else {
        window.location.replace("/" + lang + (application ? "/oauth/authorize?" + application.query : "/home"));
      }
    } catch {
      setBusy(false);
      setNotice("service");
    } finally {
      if(action==="register"&&turnstileEnabled){setTurnstileToken("");nextChallenge(n=>n+1);}
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const field = (id: string) => (event.currentTarget.elements.namedItem(id) as HTMLInputElement).value;
    if (!register && !emailStep) {
      setLoginEmail(field("login-email").trim());
      setEmailStep(true);
      setNotice(null);
      return;
    }
    if(register&&turnstileEnabled&&!turnstileToken){setNotice("captcha");return;}
    const password = field(register ? "reg-password" : "login-password");
    if (register && password !== field("reg-confirm")) { setNotice("mismatch"); return; }
    void send(register ? "register" : "login", {
      email: register ? field("reg-email") : loginEmail || field("login-email"),
      password,
      username: register ? field("reg-username") : "",
      turnstileToken,
    });
  }
  function switchMode(nextRegister: boolean) {
    setRegister(nextRegister);
    setShowEmailSignup(false);
    setEmailStep(false);
    setLoginEmail("");
    setNotice(null);
  }
  if (pending) return <Waiting initial={pending} />;
  const mainProviders = <>
    <button type="button" disabled={busy} onClick={() => google ? send("start/google", {}) : setNotice("provider")}>
      <Google /><span dir="auto">{t("المتابعة باستخدام Google","Continue with Google")}</span>
    </button>
    <button type="button" disabled={busy} onClick={() => github ? send("start/github", {}) : setNotice("provider")}>
      <GitHub /><span dir="auto">{t("المتابعة باستخدام GitHub","Continue with GitHub")}</span>
    </button>
  </>;
  const moreProviders = <>
    <button type="button" disabled={busy} onClick={() => discord ? send("start/discord", {}) : setNotice("provider")}>
      <Discord /><span dir="auto">{t("المتابعة باستخدام Discord","Continue with Discord")}</span>
    </button>
    {vercel && <button type="button" disabled={busy} onClick={() => send("start/vercel", {})}>
      <Vercel /><span dir="auto">{t("المتابعة باستخدام Vercel","Continue with Vercel")}</span>
    </button>}
    {(!linkOffer || register) && <button type="button" disabled={busy} onClick={() => vanitasx ? send("start/vanitasx", {}) : setNotice("provider")}>
      <VanitasX /><span dir="auto">{t("المتابعة باستخدام VanitasX","Continue with VanitasX")}</span>
    </button>}
  </>;
  return (
    <div lang={en ? "en" : "ar"} dir={en ? "ltr" : "rtl"} className={[styles.page, styles.authPage, application && styles.oauth].filter(Boolean).join(" ")}>
      {!hydrated && <LoadingMark en={en} pending />}
      <header className={styles.authHeader} dir="ltr">
        <a href={"/" + lang} aria-label={t("الرئيسية","Home")} className={styles.mark}><Mark /></a>
        <a className={styles.authHeaderAction} href={"/"+lang+"/login"+(register ? "" : "?mode=register")} onClick={e=>{e.preventDefault();switchMode(!register);}}>
          {register ? t("تسجيل الدخول","Log in") : t("إنشاء حساب","Sign up")}
        </a>
      </header>
      <main className={[
        register ? styles.authMain : styles.authLoginMain,
        application ? styles.oauth : "",
      ].filter(Boolean).join(" ")}>
        {application && <div className={styles.appBadge}><OAuthAppLogo name={application.name} logo={application.logo} color={application.color}/></div>}
        <h1 className={register ? undefined : styles.loginHeading}>{heading}</h1>
        {application && <div className={styles.appContext}>{t("للمتابعة إلى","to continue to")} <strong><bdi>{application.name}</bdi></strong><small dir="ltr">{application.host}</small></div>}
        {register ? (
          <>
            {!showEmailSignup ? (
              <>
                <p className={styles.authSubtitle}>{verifyEmail
                  ? t("هنبعت لك رابط لتأكيد البريد وتفعيل الحساب.","We’ll email you a link to activate your account.")
                  : t("أنشئ حسابك وابدأ رحلتك مع مجتمع Arab Code.","Create your account and join the Arab Code community.")}</p>
                <div className={styles.providers}>{mainProviders}{moreProviders}</div>
                <button type="button" className={styles.emailSwitch} disabled={busy} onClick={()=>{setShowEmailSignup(true);setNotice(null);}}>
                  {t("المتابعة باستخدام البريد الإلكتروني","Continue with Email")} <span aria-hidden="true">→</span>
                </button>
              </>
            ) : (
              <>
                <p className={styles.authSubtitle}>{t("أدخل بياناتك لإنشاء حساب جديد.","Enter your details to create your account.")}</p>
                <form className={styles.authEmailForm} key="register" id="register-form" method="post" onSubmit={submit} aria-busy={busy} onInput={()=>setNotice(null)}>
                  <div className={styles.field}>
                    <label htmlFor="reg-email">{t("البريد الإلكتروني","Email address")}</label>
                    <input required maxLength={254} type="email" id="reg-email" autoComplete="email" placeholder="you@example.com" autoCapitalize="none" spellCheck={false} dir="ltr"/>
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="reg-username">{t("اسم المستخدم","Username")}</label>
                    <input id="reg-username" minLength={3} maxLength={32} required autoComplete="username" autoCapitalize="none" placeholder="coolhandle" spellCheck={false} dir="auto"/>
                  </div>
                  <PasswordField id="reg-password" label={t("كلمة المرور","Password")} en={en} register placeholder={t("١٥ حرفًا على الأقل","At least 15 characters")}/>
                  <PasswordField id="reg-confirm" label={t("تأكيد كلمة المرور","Confirm password")} en={en} register/>
                  <Turnstile key={challengeRound} action="signup" en={en} onToken={setTurnstileToken}/>
                  <button type="submit" disabled={busy||(turnstileEnabled&&!turnstileToken)} className={styles.primary}>
                    {busy ? t("جارٍ المتابعة…","Please wait…") : t("إنشاء حساب","Create account")}
                  </button>
                </form>
                <button type="button" className={styles.emailSwitch} disabled={busy} onClick={()=>{setShowEmailSignup(false);setNotice(null);}}>
                  {t("العودة إلى خيارات التسجيل","Back to sign-up options")} <span aria-hidden="true">↑</span>
                </button>
              </>
            )}
            <p className={styles.legal}>{t("بالمتابعة، أنت توافق على","By continuing, you agree to our")} <a href={"/"+lang+"/terms"}>{t("شروط الاستخدام","Terms of Service")}</a> {t("و","and")} <a href={"/"+lang+"/privacy"}>{t("سياسة الخصوصية","Privacy Notice")}</a>.</p>
          </>
        ) : (
          <>
            {application && <p className={styles.authSubtitle}>{t("هتراجع الصلاحيات قبل ما تشارك أي بيانات.","Review permissions before sharing any data.")}</p>}
            {linkOffer && <div className={styles.linkOffer}>
              <strong>{t("عندك حساب بنفس البريد","You already have an account with this email")}</strong>
              <p>{t("اختار الربط ثم سجّل الدخول بالطريقة الأصلية خلال 10 دقائق. استخدم نفس البريد لتفعيل الدخول عبر VanitasX على المتصفح ده.","Select the option below and sign in with your original method within 10 minutes. Use the same email to enable VanitasX on this browser.")}</p>
              <label><input type="checkbox" checked={linkVanitas} disabled={busy} onChange={e=>setLinkVanitas(e.target.checked)}/>{t("ربط VanitasX على هذا المتصفح لمدة 30 يومًا، حتى بعد تسجيل الخروج","Link VanitasX on this browser for 30 days, even after signing out")}</label>
            </div>}
            <form className={styles.authEmailForm} key="login" id="login-form" method="post" onSubmit={submit} aria-busy={busy} onInput={()=>setNotice(null)}>
              <div className={styles.field}>
                <label htmlFor="login-email">{t("البريد الإلكتروني أو اسم المستخدم","Email address or username")}</label>
                <input required maxLength={254} type="text" id="login-email" autoComplete="username" placeholder={t("البريد الإلكتروني أو اسم المستخدم","Email address or username")} autoCapitalize="none" spellCheck={false} dir={loginEmail ? "auto" : en ? "ltr" : "rtl"} readOnly={emailStep} value={loginEmail} onChange={e=>setLoginEmail(e.target.value)}/>
              </div>
              {emailStep && <PasswordField id="login-password" label={t("كلمة المرور","Password")} en={en} register={false} placeholder="••••••••"/>}
              <button type="submit" disabled={busy} className={styles.emailContinue}>
                {busy ? t("جارٍ المتابعة…","Please wait…") : emailStep ? t("تسجيل الدخول","Log in") : t("المتابعة بالبريد الإلكتروني","Continue with Email")}
              </button>
              {emailStep && <button type="button" className={styles.emailSwitch} disabled={busy} onClick={()=>{setEmailStep(false);setNotice(null);document.getElementById("login-email")?.focus();}}>{t("تغيير البريد أو اسم المستخدم","Change email or username")}</button>}
            </form>
            {!emailStep && <>
              <div className={styles.authDivider} role="separator" />
              <div className={styles.providers}>{mainProviders}</div>
              <details className={styles.otherOptions}>
                <summary>
                  <span>{t("عرض خيارات أخرى","Show other options")}</span>
                  <span>{t("إخفاء الخيارات الإضافية","Hide other options")}</span>
                  <ChevronDown aria-hidden="true" />
                </summary>
                <div className={styles.providers}>{moreProviders}</div>
              </details>
            </>}
            {emailStep && <a className={styles.forgotLink} href={"/"+lang+"/reset-password"}>{t("نسيت كلمة المرور؟","Forgot password?")}</a>}
          </>
        )}
        <div role="status" className={styles.notice}>{notice && withStatus(status,messages[notice])}</div>
        {!application && <div className={styles.authFooterSwitch}>
          {register ? t("لديك حساب بالفعل؟","Already have an account?") : t("ليس لديك حساب؟","Don’t have an account?")}{" "}
          <a href={"/"+lang+"/login"+(register ? "" : "?mode=register")} onClick={e=>{e.preventDefault();switchMode(!register);}}>{register ? t("تسجيل الدخول","Log in") : t("إنشاء حساب","Sign up")}</a>
        </div>}
      </main>
      <footer className={styles.footer}>
        <nav aria-label={t("روابط المساعدة والشروط","Help and legal")}>
          {!register && !emailStep && <a href={`/${lang}/reset-password`}>{t("نسيت كلمة المرور؟","Forgot password?")}</a>}
          <a href={`/${lang}/terms`}>{t("الشروط","Terms")}</a>
          <a href={`/${lang}/privacy`}>{t("سياسة الخصوصية","Privacy Policy")}</a>
          <a href={`/${lang}/help`}>{t("مركز المساعدة","Help center")}</a>
          <a href={"mailto:"+supportAddress}>{t("الدعم","Support")}</a>
        </nav>
        <p dir="ltr">© 2026 Bmg, Inc.</p>
      </footer>
    </div>
  );
}
