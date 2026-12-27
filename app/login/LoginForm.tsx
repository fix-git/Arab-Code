"use client";
import { withStatus } from "../../lib/error-status";
import { supportAddress } from "../../lib/support-mail";
import OAuthAppLogo from "../hub/OAuthAppLogo";
import Waiting, { rememberSignup } from "./Waiting";
import LoadingMark from "../LoadingMark";
import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { PasswordField } from "./PasswordField";
import Turnstile,{turnstileEnabled} from "./Turnstile";
import { Mark, usePreferences } from "../Preferences";
import { Discord, GitHub, Google, VanitasX, Vercel } from "./Providers";
import styles from "./login.module.css";

// Only the initial server render and hydration need the logo overlay.
const subscribeHydration = () => () => {};
const onClient = () => true;
const onServer = () => false;

// A local UI hint only. Never store an identifier, address or credential.
const choiceKey = "arab-login-choice";
function readChoice() {
  try { return localStorage.getItem(choiceKey); } catch { return null; }
}
function rememberChoice(method: string) {
  try { localStorage.setItem(choiceKey, method); } catch { /* Storage is optional. */ }
}

type Notice =
  | "invalid" | "mismatch" | "credentials" | "provider" | "oauth"
  | "existing" | "limit" | "unavailable" | "username_taken"
  | "service" | "captcha";

export default function LoginForm({
  linkOffer = false, error, google, github, vanitasx, discord, vercel,
  verifyEmail, startRegistration: register, application,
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
  const providers = [
    { id: "google", name: "Google", Icon: Google, enabled: google },
    { id: "github", name: "GitHub", Icon: GitHub, enabled: github },
    { id: "discord", name: "Discord", Icon: Discord, enabled: discord },
    { id: "vercel", name: "Vercel", Icon: Vercel, enabled: vercel },
    { id: "vanitasx", name: "VanitasX", Icon: VanitasX, enabled: vanitasx && !linkOffer },
  ].filter(({ enabled }) => enabled);
  const [signupStep, setSignupStep] = useState<"providers" | "email" | "details">(providers.length ? "providers" : "email");
  const [signupEmail, setSignupEmail] = useState("");
  const lastChoice = useSyncExternalStore(subscribeHydration, readChoice, () => null);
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
    ? t("إنشاء حساب في Arab Code", "Create your account on Arab Code")
    : t("تسجيل الدخول إلى Arab Code", "Log in to Arab Code");
  useEffect(() => { document.title = heading; }, [heading]);
  useEffect(() => {
    const field = emailStep ? "login-password" : signupStep === "email" ? "reg-email"
      : signupStep === "details" ? "reg-username" : null;
    if ((emailStep || register) && field) document.getElementById(field)?.focus();
  }, [emailStep, signupStep, register]);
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
      if (!action.startsWith("start/")) rememberChoice("email");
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
        rememberChoice(action.slice("start/".length));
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
    if (register && signupStep === "email") {
      setSignupEmail(field("reg-email").trim());
      setSignupStep("details");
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
  if (pending) return <Waiting initial={pending} />;
  const signupUrl = `/${lang}/signup` + (application ? "?authorization=" + encodeURIComponent(application.query) : "");
  const loginUrl = application ? `/${lang}/oauth/authorize?${application.query}` : `/${lang}/login`;
  const providerButtons = (
    <div className={styles.providers}>
      {providers.map(({ id, name, Icon }) => (
        <button key={id} type="button" disabled={busy} onClick={() => send("start/" + id, {})}>
          <Icon />
          <span dir="auto">{t("المتابعة باستخدام " + name, "Continue with " + name)}</span>
          {lastChoice === id && <small className={styles.lastChoice}>{t("آخر اختيار", "Last selected")}</small>}
        </button>
      ))}
    </div>
  );
  function chooseSignupStep(step: "providers" | "email") {
    setSignupStep(step);
    setTurnstileToken("");
    setNotice(null);
  }
  const details = signupStep === "details";
  return (
    <div lang={en ? "en" : "ar"} dir={en ? "ltr" : "rtl"} className={[styles.page, styles.authPage, application && styles.oauth].filter(Boolean).join(" ")}>
      {!hydrated && <LoadingMark en={en} pending />}
      <header className={styles.authHeader} dir="ltr">
        <a href={"/" + lang} aria-label={t("الرئيسية","Home")} className={register ? styles.wordmark : styles.mark}>
          <Mark />{register && <span>Arab Code</span>}
        </a>
        <a className={styles.authHeaderAction} href={register ? loginUrl : signupUrl}>
          {register ? t("تسجيل الدخول","Log in") : t("إنشاء حساب","Sign up")}
        </a>
      </header>
      <main className={[
        register ? styles.authMain : styles.authLoginMain,
        application ? styles.oauth : "",
      ].filter(Boolean).join(" ")}>
        {application && <div className={styles.appBadge}><OAuthAppLogo name={application.name} logo={application.logo} color={application.color}/></div>}
        {register ? (
          <h1>{t("إنشاء حساب","Create your account")}<br />{t("في","on")} <bdi>Arab Code</bdi></h1>
        ) : <h1 className={styles.loginHeading}>{heading}</h1>}
        {application && <div className={styles.appContext}>{t("للمتابعة إلى","to continue to")} <strong><bdi>{application.name}</bdi></strong><small dir="ltr">{application.host}</small></div>}
        {register ? (
          <>
            {signupStep === "providers" ? (
              <>
                {providerButtons}
                <button type="button" className={styles.emailSwitch} disabled={busy} onClick={() => chooseSignupStep("email")}>
                  {t("المتابعة بالبريد الإلكتروني", "Continue with Email")} <ArrowRight aria-hidden />
                </button>
              </>
            ) : (
              <form className={styles.authEmailForm} key="register" id="register-form" method="post" onSubmit={submit} aria-busy={busy} onInput={() => setNotice(null)}>
                <div className={styles.field}>
                  <label className={details ? undefined : styles.visuallyHidden} htmlFor="reg-email">{t("البريد الإلكتروني","Email address")}</label>
                  <input required maxLength={254} type="email" id="reg-email" autoComplete="email" placeholder="you@example.com" autoCapitalize="none" spellCheck={false} dir="ltr" value={signupEmail} onChange={e => setSignupEmail(e.target.value)} />
                </div>
                {details && <>
                  <div className={styles.field}>
                    <label htmlFor="reg-username">{t("اسم المستخدم","Username")}</label>
                    <input id="reg-username" minLength={3} maxLength={32} required autoComplete="username" autoCapitalize="none" placeholder="coolhandle" spellCheck={false} dir="auto"/>
                  </div>
                  <PasswordField id="reg-password" label={t("كلمة المرور","Password")} en={en} register placeholder={t("١٥ حرفًا على الأقل","At least 15 characters")}/>
                  <PasswordField id="reg-confirm" label={t("تأكيد كلمة المرور","Confirm password")} en={en} register/>
                  {verifyEmail && <p className={styles.authSubtitle}>{t("هنبعت لك رابط لتأكيد البريد وتفعيل الحساب.","We’ll email you a link to activate your account.")}</p>}
                  <Turnstile key={challengeRound} action="signup" en={en} onToken={setTurnstileToken}/>
                </>}
                <button type="submit" disabled={busy || (details && turnstileEnabled && !turnstileToken)} className={styles.emailContinue}>
                  {busy ? t("جارٍ المتابعة…","Please wait…") : details ? t("إنشاء حساب","Create account") : t("المتابعة بالبريد الإلكتروني","Continue with Email")}
                </button>
              </form>
            )}
            <p className={styles.legal}>{t("بالمتابعة، أنت توافق على","By continuing, you agree to our")} <a href={"/"+lang+"/terms"}>{t("شروط الاستخدام","Terms of Service")}</a> {t("و","and")} <a href={"/"+lang+"/privacy"}>{t("سياسة الخصوصية","Privacy Notice")}</a>.</p>
            {providers.length > 0 && signupStep !== "providers" && <button type="button" className={styles.emailSwitch} disabled={busy} onClick={() => chooseSignupStep("providers")}>
              <ArrowRight className={styles.back} aria-hidden /> {t("طرق التسجيل الأخرى","Other sign-up options")}
            </button>}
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
            {!emailStep && providers.length > 0 && <>
              <div className={styles.authDivider} role="separator" />
              {providerButtons}
            </>}
            {emailStep && <a className={styles.forgotLink} href={"/"+lang+"/reset-password"}>{t("نسيت كلمة المرور؟","Forgot password?")}</a>}
          </>
        )}
        <div role="status" className={styles.notice}>{notice && withStatus(status,messages[notice])}</div>
        {!register && !application && <div className={styles.authFooterSwitch}>
          {t("ليس لديك حساب؟","Don’t have an account?")}{" "}
          <a href={signupUrl}>{t("إنشاء حساب","Sign up")}</a>
        </div>}
      </main>
      <footer className={styles.footer}>
        <nav aria-label={t("روابط المساعدة والشروط","Help and legal")}>
          {!register && !emailStep && <a href={`/${lang}/reset-password`}>{t("نسيت كلمة المرور؟","Forgot password?")}</a>}
          {!register && <>
            <a href={`/${lang}/terms`}>{t("الشروط","Terms")}</a>
            <a href={`/${lang}/privacy`}>{t("سياسة الخصوصية","Privacy Policy")}</a>
          </>}
          <a href={`/${lang}/help`}>{t("مركز المساعدة","Help center")}</a>
          <a href={"mailto:"+supportAddress}>{t("الدعم","Support")}</a>
        </nav>
        <p dir="ltr">© 2026 Bmg, Inc.</p>
      </footer>
    </div>
  );
}
