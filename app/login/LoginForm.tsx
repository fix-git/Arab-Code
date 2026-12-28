"use client";
import { withStatus } from "../../lib/error-status";
import { supportAddress } from "../../lib/support-mail";
import OAuthAppLogo from "../hub/OAuthAppLogo";
import Waiting, { rememberSignup } from "./Waiting";
import LoadingMark from "../LoadingMark";
import { useEffect, useState, useSyncExternalStore, type FormEvent } from "react";
import { ArrowRight, Camera, ArrowLeft } from "lucide-react";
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

function CodeField({id,label,busy,invalid}:{id:string;label:string;busy:boolean;invalid:boolean}) {
  const [digits,setDigits]=useState("");
  const [cursor,move]=useState(0);
  useEffect(()=>{
    if(invalid) {
      const el=document.getElementById(id) as HTMLInputElement|null;
      el?.focus();
      el?.select();
    }
  },[invalid,id]);
  return <div className={styles.codeCells} dir="ltr">
    {Array.from({length:8},(_,i)=><span aria-hidden key={i} data-current={i===Math.min(cursor,7)}>{digits[i]}</span>)}
    <input id={id} name={id} type="text" inputMode="numeric" autoComplete="one-time-code" required
      aria-label={label} aria-invalid={invalid} pattern="[0-9]{8}" readOnly={busy} value={digits}
      onSelect={e=>move(e.currentTarget.selectionStart??0)}
      onClick={e=>{
        const input=e.currentTarget,rect=input.getBoundingClientRect();
        const pos=Math.max(0,Math.min(digits.length,Math.floor((e.clientX-rect.left)*8/rect.width)));
        input.setSelectionRange(pos,Math.min(pos+1,digits.length));move(pos);
      }}
      onChange={e=>{
        const input=e.currentTarget;
        const value=input.value.replace(/[٠-٩۰-۹]/g,c=>String(c.charCodeAt(0)%16)).replace(/[^0-9]/g,"").slice(0,8);
        input.value=value;
        setDigits(value);move(value.length);
        if(value.length===8&&!busy)input.form?.requestSubmit();
      }}/>
  </div>;
}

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
  const [signupStep, setSignupStep] = useState<"providers" | "email" | "otp" | "details" | "photo">(providers.length ? "providers" : "email");
  const [displayName,setDisplayName]=useState("");
  const [handle,setHandle]=useState("");
  const [photo,setPhoto]=useState<File|null>(null);
  const [preview,setPreview]=useState("");
  const [hint,setHint]=useState("");
  const [created,setCreated]=useState(false);
  const setup=register && (signupStep==="details" || signupStep==="photo");
  useEffect(()=>{
    if (!photo) { setPreview(""); return; }
    const url=URL.createObjectURL(photo);
    setPreview(url);
    return ()=>URL.revokeObjectURL(url);
  },[photo]);
  function finish(){
    window.location.replace("/" + lang + (application ? "/oauth/authorize?" + application.query : "/home"));
  }
  const [expanded, setExpanded] = useState(false);
  const [resendWait,setResendWait]=useState(0);
  useEffect(()=>{
    if (!resendWait || signupStep!=="otp") return;
    const timer=setTimeout(()=>setResendWait(n=>Math.max(0,n-1)),1000);
    return ()=>clearTimeout(timer);
  },[resendWait,signupStep]);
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
      : signupStep === "details" ? "reg-name" : null;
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
        if(action==="register" && ["username_taken","invalid","unavailable"].includes(data.error)){
          setSignupStep("details");
          if(data.error==="invalid"){
            setHint(t("راجع البيانات. لو مرّت ١٠ دقايق، ارجع وأكّد بريدك تاني.","Check your details. After 10 minutes, verify your email again."));
            setBusy(false);return;
          }
        }
        setNotice(Object.hasOwn(messages, data.error) ? data.error : "service",res.status);
        setBusy(false);
        return;
      }
      if (action === "signup-otp-request") { setResendWait(60); setSignupStep("otp"); setBusy(false); return; }
      if (action === "otp-request") { setLoginStep("code"); setBusy(false); return; }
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
        if(action==="register"){
          const warnings:string[]=[];
          if(data.profilePending) warnings.push(t("راجع الاسم واسم المستخدم في إعدادات الملف الشخصي.","Check your name and username in profile settings."));
          if(photo){
            try{
              const uploaded=await fetch("/api/profile/image?slot=avatar",{method:"POST",headers:{"x-previous-image":""},body:photo});
              if(!uploaded.ok) throw Error();
            }catch{warnings.push(t("تعذّر رفع الصورة. تقدر تضيفها من ملفك الشخصي.","Photo upload failed. Add it later from your profile."));}
          }
          if(warnings.length){setCreated(true);setHint(warnings.join(" "));setBusy(false);return;}
        }
        finish();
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
    if(!register){void send("login",{email:loginEmail || field("login-email"),password:field("login-password"),username:"",turnstileToken});return;}
    if(signupStep==="photo") void send("register",{email:signupEmail,displayName:displayName.trim(),username:handle.trim().toLowerCase(),turnstileToken});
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
  const checking=register?signupStep==="otp"&&notice!=="existing":loginStep==="code";
  const verification=(
    <form className={styles.verifyForm} key={register?"signup-otp":"login-otp"} id={register?"register-form":"login-form"} method="post" onSubmit={submit} aria-busy={busy} onInput={()=>setNotice(null)}>
      <p className={styles.codeHint}>
        {register?t("لو البريد مش مسجّل، هنبعت كود التحقق إلى","If this email is new, we’ll send a code to"):t("لو عندك حساب بالبريد الإلكتروني، أرسلنا كود الدخول إلى","If you have an email account, we sent a sign-in code to")}{" "}
        <strong><bdi dir="ltr">{register?signupEmail:loginEmail}</bdi></strong>
      </p>
      {register&&<p className={styles.codeLegal}>{t("عندك حساب بالفعل؟","Already registered?")} <a href={loginUrl}>{t("تسجيل الدخول","Log in")}</a></p>}
      {register&&<p className={styles.codeLegal}>{t("بإدخال كود التحقق، أنت توافق على","By entering the verification code, you agree to our")}{" "}
        <a href={`/${lang}/terms`}>{t("شروط الاستخدام","Terms of Service")}</a> {t("و","and")} <a href={`/${lang}/privacy`}>{t("سياسة الخصوصية","Privacy Notice")}</a>.
      </p>}
      <CodeField id={register?"signup-otp":"login-otp"} label={t("كود التحقق من ٨ أرقام","8-digit verification code")} busy={busy} invalid={!!notice}/>
      <div role="status" className={styles.codeStatus}>{busy?t("جارٍ المتابعة…","Please wait…"):notice?withStatus(status,messages[notice]):null}</div>
      <button type="button" disabled={busy} onClick={()=>{
        setNotice(null);
        if(register)chooseSignupStep("email");
        else {setLoginStep("email");setTimeout(()=>document.getElementById("login-email")?.focus(),0)}
      }}>{t("استخدام بريد إلكتروني آخر","Use a different email")}</button>
      {register&&providers.length>0&&<button className={styles.codeOptions} type="button" disabled={busy} onClick={()=>chooseSignupStep("providers")}>
        <ArrowRight className={styles.back} aria-hidden/>{t("طرق التسجيل الأخرى","Other sign-up options")}
      </button>}
      <details className={styles.codeHelp}>
        <summary>{t("لم يصلك الكود؟","Didn't get a code?")}</summary>
        <button type="button" disabled={busy||(register&&resendWait>0)} onClick={()=>void send(register?"signup-otp-request":"otp-request",{email:register?signupEmail:loginEmail})}>{t("إعادة إرسال الكود","Resend code")}{register&&resendWait>0?` (${resendWait})`:""}</button>
        {!register&&<button type="button" disabled={busy} onClick={()=>{setLoginStep("password");setNotice(null)}}>{t("الدخول بكلمة المرور","Use password instead")}</button>}
      </details>
    </form>
  );
  return (
    <div lang={en ? "en" : "ar"} dir={en ? "ltr" : "rtl"} className={[styles.page, styles.authPage, checking && styles.verifying, application && styles.oauth].filter(Boolean).join(" ")}>
      {!hydrated && <LoadingMark en={en} pending><AuthMark /></LoadingMark>}
      <header className={styles.authHeader} dir="ltr">
        <a href={"/" + lang} aria-label={t("الرئيسية","Home")} className={register ? styles.wordmark : styles.mark}>
          <AuthMark />{register && <span>Arab Code</span>}
        </a>
        {(!checking||register)&&<a className={styles.authHeaderAction} href={register ? loginUrl : signupUrl}>
          {register ? t("تسجيل الدخول","Log in") : t("إنشاء حساب","Sign up")}
        </a>}
      </header>
      <main className={[
        register ? styles.authMain : styles.authLoginMain,
        application ? styles.oauth : "",
      ].filter(Boolean).join(" ")}>
        {application && <div className={styles.appBadge}><OAuthAppLogo name={application.name} logo={application.logo} color={application.color}/></div>}
        {setup ? <>
          {!created && <button type="button" className={styles.setupBack} aria-label={t("رجوع","Back")} disabled={busy} onClick={()=>{
            setTurnstileToken("");setNotice(null);setHint("");
            if(signupStep==="photo") setSignupStep("details");
            else {setPhoto(null);setHandle("");setDisplayName("");chooseSignupStep("email");}
          }}>{en?<ArrowLeft size={20}/>:<ArrowRight size={20}/>}</button>}
          <h1>{created?t("تم إنشاء حسابك","Account created"):signupStep==="details"?t("ملئ بيانات حساب","Account details"):t("صورة الملف الشخصي","Profile picture")}</h1>
        </> : checking ? (register?<h1>{t("أول مشروع لك","Your first project")}<br/>{t("يبدأ من هنا","starts here")}</h1>:<h1 className={styles.loginHeading}>{t("راجع بريدك الإلكتروني","Check your email")}</h1>) : register ? (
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
              verification

            ) : created ? <div className={styles.authEmailForm}><p role="status">{hint}</p><button className={styles.emailContinue} type="button" onClick={finish}>{t("متابعة","Continue")}</button></div>
            : signupStep==="details" ? (
              <form className={styles.authEmailForm} key="signup-details" onSubmit={event=>{
                event.preventDefault();
                if(!displayName.trim() || !/^[a-zA-Z][a-zA-Z0-9_-]{2,23}$/.test(handle.trim())){
                  setHint(t("اكتب اسم الحساب واسم مستخدم يبدأ بحرف إنجليزي ويحتوي على ٣ إلى ٢٤ حرفًا أو رقمًا أو شرطة أو شرطة سفلية.","Enter a name and a 3–24 character username starting with a letter. Use English letters, numbers, _ or -."));return;
                }
                setHint("");setNotice(null);setSignupStep("photo");
              }} onInput={()=>{setHint("");setNotice(null);}}>
                <div className={styles.stepEnter}>
                  <div className={styles.field}>
                    <label htmlFor="reg-name">{t("اسم الحساب","Display name")}</label>
                    <input required id="reg-name" maxLength={60} autoComplete="name" placeholder={t("اسمك كما سيظهر للآخرين","Your public name")} dir="auto" value={displayName} onChange={e=>setDisplayName(e.target.value)}/>
                  </div>
                  <div className={styles.field}>
                    <label htmlFor="reg-username">{t("اسم المستخدم","Username")}</label>
                    <div className={styles.handleInput} dir="ltr"><span aria-hidden="true">@</span>
                    <input id="reg-username" maxLength={24} required autoComplete="username" autoCapitalize="none" placeholder="username" spellCheck={false} dir="ltr" value={handle} onChange={e=>setHandle(e.target.value.replace(/^@/,"").toLowerCase())}/></div>
                  </div>
                  {hint&&<p role="alert">{hint}</p>}
                  <button type="submit" className={styles.emailContinue}>{t("التالي","Next")}</button>
                </div>
              </form>
            ) : (
              <form className={styles.authEmailForm} key="signup-photo" id="register-form" method="post" onSubmit={submit} aria-busy={busy}>
                <div className={styles.stepEnter}>
                  <label className={styles.avatarPicker} style={preview?{backgroundImage:"url("+preview+")"}:undefined}>
                    <input type="file" aria-label={t("اختيار صورة","Choose photo")} disabled={busy} accept="image/jpeg,image/png,image/webp" onChange={e=>{
                      const file=e.target.files?.[0];e.target.value="";
                      if(!file)return;
                      if(file.size>4194304||!["image/jpeg","image/png","image/webp"].includes(file.type)){
                        setHint(t("اختر صورة PNG أو JPG أو WEBP حتى ٤ ميجابايت.","Choose a PNG, JPG or WebP up to 4 MB."));return;
                      }
                      setHint("");setPhoto(file);
                    }}/>
                    {!preview&&Array.from(displayName.trim())[0]}
                    <span><Camera size={18}/></span>
                  </label>
                  <div className={styles.photoNote}>
                    {photo?<button type="button" disabled={busy} onClick={()=>{setPhoto(null);setHint("");}}>{t("إزالة الصورة","Remove photo")}</button>:t("اضغط لاختيار صورة (اختياري)","Choose a photo (optional)")}
                  </div>
                  {hint&&<p role="alert">{hint}</p>}
                  <Turnstile key={challengeRound} action="signup" en={en} onToken={setTurnstileToken}/>
                  <button type="submit" disabled={busy || (turnstileEnabled && !turnstileToken)} className={styles.emailContinue}>
                    {busy ? t("جارٍ المتابعة…","Please wait…") : t("إنشاء حساب","Create account")}
                  </button>
                </div>
              </form>
            )}
            {!checking&&!setup&&<p className={styles.legal}>{t("بالمتابعة، أنت توافق على","By continuing, you agree to our")} <a href={"/"+lang+"/terms"}>{t("شروط الاستخدام","Terms of Service")}</a> {t("و","and")} <a href={"/"+lang+"/privacy"}>{t("سياسة الخصوصية","Privacy Notice")}</a>.</p>}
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
                  {loginEmail.includes("@") && <button type="button" className={styles.emailSwitch} disabled={busy} onClick={()=>{void send("otp-request",{email:loginEmail});}}>
                    {t("الدخول بكود يصل على البريد بدلاً من كلمة المرور","Use an emailed code instead")}
                  </button>}
                </div>
              </form>
            ) : loginStep === "code" ? (
              verification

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
        {!checking&&<div role="status" className={styles.notice}>{notice && withStatus(status,messages[notice])}</div>}
        {!checking && !register && !application && <div className={styles.authFooterSwitch}>
          {t("ليس لديك حساب؟","Don’t have an account?")}{" "}
          <a href={signupUrl}>{t("إنشاء حساب","Sign up")}</a>
        </div>}
      </main>
      {(!checking||!register)&&<footer className={styles.footer}>
        <nav aria-label={t("روابط المساعدة والشروط","Help and legal")}>
          {!register && loginStep === "email" && <a href={`/${lang}/reset-password`}>{t("نسيت كلمة المرور؟","Forgot password?")}</a>}
          {!register && <>
            <a href={`/${lang}/terms`}>{t("الشروط","Terms")}</a>
            <a href={`/${lang}/privacy`}>{t("سياسة الخصوصية","Privacy Policy")}</a>
          </>}
          {!checking&&<><a href={`/${lang}/help`}>{t("مركز المساعدة","Help center")}</a>
          <a href={"mailto:"+supportAddress}>{t("الدعم","Support")}</a></>}
        </nav>
        {!checking&&<p dir="ltr">© 2026 Bmg, Inc.</p>}
      </footer>}
    </div>
  );
}
