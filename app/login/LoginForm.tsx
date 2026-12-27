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
import { usePreferences } from "../Preferences";
import { Discord, GitHub, Google, VanitasX, Vercel } from "./Providers";
import styles from "./login.module.css";

// Both public logo variants use the same paths. Inline them for the header and loading state.
function AuthMark() {
  return (
    <svg viewBox="0 0 1536 1536" className={`arabMark ${styles.authLogo}`} aria-hidden="true">
      <g transform="translate(768 768) scale(2)">
        <path d="M-355 305 L-92 -305 H92 L5 -135 L0 -146 L-193 305 Z" />
        <path d="M119 -241 L355 305 H192 L137 176 H-79 L-30 61 H88 L31.5 -71 Z" />
      </g>
    </svg>
  );
}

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
  | "service" | "captcha" | "invalid_code";

export default function LoginForm({
  error, google, github, vanitasx, discord, vercel,
  verifyEmail, startRegistration: register, application,
}: {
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
    { id: "vanitasx", name: "VanitasX", Icon: VanitasX, enabled: vanitasx },
  ].filter(({ enabled }) => enabled);
  const [signupStep, setSignupStep] = useState<"providers" | "email" | "otp" | "details">(providers.length ? "providers" : "email");
  const [expanded, setExpanded] = useState(false);
  const [signupEmail, setSignupEmail] = useState("");
  const lastChoice = useSyncExternalStore(subscribeHydration, readChoice, () => null);
  const [loginStep, setLoginStep] = useState<"email" | "code" | "password">("email");
  const [loginEmail, setLoginEmail] = useState("");
  const [status,setStatus] = useState<number>();
  const [notice, showNotice] = useState<Notice | null>(error === "existing" ? "existing" : error ? "oauth" : null);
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
    const field = loginStep === "password" ? "login-password" : loginStep === "code" ? "login-otp"
      : signupStep === "email" ? "reg-email"
      : signupStep === "otp" ? "signup-otp"
      : signupStep === "details" ? "reg-username" : null;
    if ((loginStep !== "email" || register) && field) document.getElementById(field)?.focus();
  }, [loginStep, signupStep, register]);
  const messages: Record<Notice, string> = {
    captcha: t("أعد التحقق قبل تسجيل الحساب.","Complete the verification again to register."),
    mismatch: t("كلمتا المرور غير متطابقتين.", "The passwords do not match."),
    invalid: t("راجع البريد واسم المستخدم وكلمة المرور. الاسم من ٣ إلى ٣٢ حرفًا أو رقمًا أو شرطة، وكلمة المرور ١٥ حرفًا على الأقل.", "Check your email, username (3–32 letters, numbers, hyphens or underscores) and password (15 or more characters)."),
    credentials: t("بيانات الدخول غير صحيحة.", "Incorrect sign-in details."),
    invalid_code: t("الكود غير صحيح أو منتهي. جرّب تاني أو ابعت كود جديد.", "That code is incorrect or expired. Try again or request a new one."),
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
        body: JSON.stringify({ ...body, lang,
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
      if (action === "signup-otp-request") { setSignupStep("otp"); setBusy(false); return; }
      if (action === "otp-request") { setBusy(false); return; }
      if (action === "signup-otp-verify") { setBusy(false); setSignupStep("details"); setNotice(null); return; }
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
    if (!register && loginStep === "email") {
      const identifier = field("login-email").trim();
      setLoginEmail(identifier);
      setNotice(null);
      if (identifier.includes("@")) {
        // Passwordless: email a one-time code instead of asking a password.
        // Usernames (no @) keep the password step.
        void send("otp-request", { email: identifier });
        setLoginStep("code");
      } else setLoginStep("password");
      return;
    }
    if (!register && loginStep === "code") {
      void send("otp-login", { email: loginEmail, code: field("login-otp").trim() });
      return;
    }
    if (register && signupStep === "email") {
      const address = field("reg-email").trim();
      setSignupEmail(address);
      setNotice(null);
      void send("signup-otp-request", { email: address });
      return;
    }
    if (register && signupStep === "otp") {
      void send("signup-otp-verify", { email: signupEmail, code: field("signup-otp").trim() });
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
  const limit = register ? 4 : 5;
  const providerButtons = (
    <div className={styles.providers}>
      {providers.slice(0, expanded ? providers.length : limit).map(({ id, name, Icon }) => (
        <button key={id} type="button" disabled={busy} onClick={() => send("start/" + id, {})}>
          <Icon />
          <span dir="auto">{t("المتابعة باستخدام " + name, "Continue with " + name)}</span>
          {lastChoice === id && <small className={styles.lastChoice}>{t("آخر اختيار", "Last selected")}</small>}
        </button>
      ))}
      {providers.length > limit && (
        <button type="button" className={styles.moreProviders} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? t("خيارات أقل", "Fewer options") : t("خيارات أخرى", "More options")}
        </button>
      )}
    </div>
  );
  function chooseSignupStep(step: "providers" | "email") {
    setSignupStep(step);
    setTurnstileToken("");
    setNotice(null);
  }
  return (
    <div lang={en ? "en" : "ar"} dir={en ? "ltr" : "rtl"} className={[styles.page, styles.authPage, application && styles.oauth].filter(Boolean).join(" ")}>
      {!hydrated && <LoadingMark en={en} pending><AuthMark /></LoadingMark>}
      <header className={styles.authHeader} dir="ltr">
        <a href={"/" + lang} aria-label={t("الرئيسية","Home")} className={register ? styles.wordmark : styles.mark}>
          <AuthMark />{register && <span>Arab Code</span>}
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
              <div key="signup-providers" className={styles.stepEnter}>
                {providerButtons}
                <button type="button" className={styles.emailSwitch} disabled={busy} onClick={() => chooseSignupStep("email")}>
                  {t("المتابعة بالبريد الإلكتروني", "Continue with Email")} <ArrowRight aria-hidden />
                </button>
              </div>
            ) : signupStep === "email" ? (
              <form className={styles.authEmailForm} key="signup-email" id="register-form" method="post" onSubmit={submit} aria-busy={busy} onInput={() => setNotice(null)}>
                <div className={styles.stepEnter}>
                  <div className={styles.field}>
                    <label htmlFor="reg-email">{t("البريد الإلكتروني","Email address")}</label>
                    <input required maxLength={254} type="email" id="reg-email" autoComplete="email" placeholder="you@example.com" autoCapitalize="none" spellCheck={false} dir="ltr" value={signupEmail} onChange={e => setSignupEmail(e.target.value)} />
                  </div>
                  <button type="submit" disabled={busy} className={styles.emailContinue}>
                    {busy ? t("جارٍ المتابعة…","Please wait…") : t("المتابعة بالبريد الإلكتروني","Continue with Email")}
                  </button>
                </div>
              </form>
            ) : signupStep === "otp" && notice === "existing" ? (
              <div className={styles.authEmailForm}>
                <a className={styles.emailContinue} href={loginUrl}>{t("تسجيل الدخول","Sign in")}</a>
                <button type="button" className={styles.emailSwitch} onClick={()=>{setSignupStep("email");setNotice(null);}}>{t("استخدم بريدًا آخر","Use another email")}</button>
              </div>
            ) : signupStep === "otp" ? (
              <form className={styles.authEmailForm} key="signup-otp-step" id="register-form" method="post" onSubmit={submit} aria-busy={busy} onInput={() => setNotice(null)}>
                <div className={styles.stepEnter}>
                  <div className={styles.stepIdentity}>
                    <button type="button" className={styles.stepBack} disabled={busy} aria-label={t("رجوع للبريد الإلكتروني","Back to email")} title={t("رجوع للبريد الإلكتروني","Back to email")} onClick={()=>{setSignupStep("email");setNotice(null);setTimeout(()=>document.getElementById("reg-email")?.focus(),0);}}><ArrowRight aria-hidden /></button>
                    <bdi dir="ltr">{signupEmail}</bdi>
                    <input type="hidden" id="reg-email" value={signupEmail} readOnly />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="signup-otp">{t("كود التحقق","Verification code")}</label>
                    <input required id="signup-otp" name="signup-otp" autoComplete="one-time-code" inputMode="numeric" maxLength={8} pattern="[0-9]{8}" placeholder="12345678" autoCapitalize="none" spellCheck={false} dir="ltr"/>
                  </div>
                  <p className={styles.authSubtitle}>{t("أدخل الكود المكوّن من ٨ أرقام لتأكيد بريدك. لو البريد مرتبط بحساب، هنوجّهك لتسجيل الدخول.","Enter the 8-digit code to confirm your email. If you already have an account, we’ll direct you to sign in.")}</p>
                  <button type="submit" disabled={busy} className={styles.emailContinue}>
                    {busy ? t("جارٍ المتابعة…","Please wait…") : t("تأكيد وإكمال التسجيل","Verify & continue")}
                  </button>
                  <button type="button" className={styles.emailSwitch} disabled={busy} onClick={()=>void send("signup-otp-request",{email:signupEmail})}>
                    {t("إعادة إرسال الكود","Resend code")}
                  </button>
                </div>
              </form>
            ) : (
              <form className={styles.authEmailForm} key="signup-details" id="register-form" method="post" onSubmit={submit} aria-busy={busy} onInput={() => setNotice(null)}>
                <div className={styles.stepEnter}>
                  <div className={styles.stepIdentity}>
                    <button type="button" className={styles.stepBack} disabled={busy} aria-label={t("رجوع للبريد الإلكتروني","Back to email")} title={t("رجوع للبريد الإلكتروني","Back to email")} onClick={()=>{setSignupStep("email");setNotice(null);setTimeout(()=>document.getElementById("reg-email")?.focus(),0);}}><ArrowRight aria-hidden /></button>
                    <bdi dir="ltr">{signupEmail}</bdi>
                    <input type="hidden" id="reg-email" value={signupEmail} readOnly />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="reg-username">{t("اسم المستخدم","Username")}</label>
                    <input id="reg-username" minLength={3} maxLength={32} required autoComplete="username" autoCapitalize="none" placeholder="coolhandle" spellCheck={false} dir="auto"/>
                  </div>
                  <PasswordField id="reg-password" label={t("كلمة المرور (اختياري)","Password (optional)")} en={en} register optional placeholder={t("اختياري — ١٥ حرفًا على الأقل لو حطيته","Optional — at least 15 characters if set")}/>
                  <PasswordField id="reg-confirm" label={t("تأكيد كلمة المرور (اختياري)","Confirm password (optional)")} en={en} register optional/>
                  <p className={styles.authSubtitle}>{t("بريدك اتأكد بالكود. كلمة المرور اختيارية — تقدر تدخل بالكود في أي وقت.","Your email is verified. A password is optional — you can sign in with a code anytime.")}</p>
                  <Turnstile key={challengeRound} action="signup" en={en} onToken={setTurnstileToken}/>
                  <button type="submit" disabled={busy || (turnstileEnabled && !turnstileToken)} className={styles.emailContinue}>
                    {busy ? t("جارٍ المتابعة…","Please wait…") : t("إنشاء حساب","Create account")}
                  </button>
                </div>
              </form>
            )}
            <p className={styles.legal}>{t("بالمتابعة، أنت توافق على","By continuing, you agree to our")} <a href={"/"+lang+"/terms"}>{t("شروط الاستخدام","Terms of Service")}</a> {t("و","and")} <a href={"/"+lang+"/privacy"}>{t("سياسة الخصوصية","Privacy Notice")}</a>.</p>
          </>
        ) : (
          <>
            {signupStep === "email" && providers.length > 0 && (
              <button type="button" className={styles.emailSwitch} disabled={busy} onClick={() => chooseSignupStep("providers")}>
                <ArrowRight className={styles.back} aria-hidden /> {t("طرق التسجيل الأخرى", "Other sign-up options")}
              </button>
            )}
            {application && <p className={styles.authSubtitle}>{t("هتراجع الصلاحيات قبل ما تشارك أي بيانات.","Review permissions before sharing any data.")}</p>}
            {loginStep === "password" ? (
              <form className={styles.authEmailForm} key="login-password-step" id="login-form" method="post" onSubmit={submit} aria-busy={busy} onInput={()=>setNotice(null)}>
                <div className={styles.stepEnter}>
                  <div className={styles.stepIdentity}>
                    <button type="button" className={styles.stepBack} disabled={busy} aria-label={t("تغيير البريد أو اسم المستخدم","Change email or username")} title={t("تغيير البريد أو اسم المستخدم","Change email or username")} onClick={()=>{setLoginStep("email");setNotice(null);setTimeout(()=>document.getElementById("login-email")?.focus(),0);}}><ArrowRight aria-hidden /></button>
                    <bdi dir="auto">{loginEmail}</bdi>
                    <input type="hidden" id="login-email" value={loginEmail} readOnly />
                  </div>
                  <PasswordField id="login-password" label={t("كلمة المرور","Password")} en={en} register={false} placeholder="••••••••"/>
                  <button type="submit" disabled={busy} className={styles.emailContinue}>
                    {busy ? t("جارٍ المتابعة…","Please wait…") : t("تسجيل الدخول","Log in")}
                  </button>
                  {loginEmail.includes("@") && <button type="button" className={styles.emailSwitch} disabled={busy} onClick={()=>{void send("otp-request",{email:loginEmail});setLoginStep("code");}}>
                    {t("الدخول بكود يصل على البريد بدلاً من كلمة المرور","Use an emailed code instead")}
                  </button>}
                </div>
              </form>
            ) : loginStep === "code" ? (
              <form className={styles.authEmailForm} key="login-code-step" id="login-form" method="post" onSubmit={submit} aria-busy={busy} onInput={()=>setNotice(null)}>
                <div className={styles.stepEnter}>
                  <div className={styles.stepIdentity}>
                    <button type="button" className={styles.stepBack} disabled={busy} aria-label={t("تغيير البريد أو اسم المستخدم","Change email or username")} title={t("تغيير البريد أو اسم المستخدم","Change email or username")} onClick={()=>{setLoginStep("email");setNotice(null);setTimeout(()=>document.getElementById("login-email")?.focus(),0);}}><ArrowRight aria-hidden /></button>
                    <bdi dir="auto">{loginEmail}</bdi>
                    <input type="hidden" id="login-email" value={loginEmail} readOnly />
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="login-otp">{t("كود الدخول","Sign-in code")}</label>
                    <input required id="login-otp" name="login-otp" autoComplete="one-time-code" inputMode="numeric" maxLength={8} pattern="[0-9]{8}" placeholder="12345678" autoCapitalize="none" spellCheck={false} dir="ltr"/>
                  </div>
                  <p className={styles.authSubtitle}>{t("بعتنا لك كود من ٨ أرقام على بريدك. لو حسابك بمزوّد تاني (Google/GitHub)، كمّل من هناك.","We emailed you an 8-digit code. If your account uses another provider (Google/GitHub), continue there instead.")}</p>
                  <button type="submit" disabled={busy} className={styles.emailContinue}>
                    {busy ? t("جارٍ المتابعة…","Please wait…") : t("تسجيل الدخول بالكود","Log in with code")}
                  </button>
                  <button type="button" className={styles.emailSwitch} disabled={busy} onClick={()=>void send("otp-request",{email:loginEmail})}>
                    {t("إعادة إرسال الكود","Resend code")}
                  </button>
                  <button type="button" className={styles.emailSwitch} disabled={busy} onClick={()=>{setLoginStep("password");setNotice(null);}}>
                    {t("استخدام كلمة المرور بدلاً من ذلك","Use password instead")}
                  </button>
                </div>
              </form>
            ) : (
              <>
                <form className={styles.authEmailForm} key="login-email-step" id="login-form" method="post" onSubmit={submit} aria-busy={busy} onInput={()=>setNotice(null)}>
                  <div className={styles.stepEnter}>
                    <div className={styles.field}>
                      <label htmlFor="login-email">{t("البريد الإلكتروني أو اسم المستخدم","Email address or username")}</label>
                      <input required maxLength={254} type="text" id="login-email" autoComplete="username" placeholder={t("البريد الإلكتروني أو اسم المستخدم","Email address or username")} autoCapitalize="none" spellCheck={false} dir={loginEmail ? "auto" : en ? "ltr" : "rtl"} value={loginEmail} onChange={e=>setLoginEmail(e.target.value)}/>
                    </div>
                    <button type="submit" disabled={busy} className={styles.emailContinue}>
                      {busy ? t("جارٍ المتابعة…","Please wait…") : t("المتابعة بالبريد الإلكتروني","Continue with Email")}
                    </button>
                  </div>
                </form>
                {providers.length > 0 && <>
                  <div className={styles.authDivider} role="separator" />
                  {providerButtons}
                </>}
              </>
            )}
            {loginStep === "password" && <a className={styles.forgotLink} href={"/"+lang+"/reset-password"}>{t("نسيت كلمة المرور؟","Forgot password?")}</a>}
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
          {!register && loginStep === "email" && <a href={`/${lang}/reset-password`}>{t("نسيت كلمة المرور؟","Forgot password?")}</a>}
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
