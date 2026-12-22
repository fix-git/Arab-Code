"use client";
import { withStatus } from "../../lib/error-status";
import { supportAddress } from "../../lib/support-mail";
import OAuthAppLogo from "../hub/OAuthAppLogo";
import Waiting, { rememberSignup } from "./Waiting";
import LoadingMark from "../LoadingMark";
import { useEffect, useState, type FormEvent } from "react";
import { PasswordField } from "./PasswordField";
import Turnstile,{turnstileEnabled} from "./Turnstile";
import { Mark, usePreferences } from "../Preferences";
import { Discord, GitHub, Google, VanitasX } from "./Providers";
import styles from "./login.module.css";

type Notice =
  | "invalid"
  | "mismatch"
  | "credentials"
  | "provider"
  | "oauth"
  | "existing"
  | "limit"
  | "unavailable"
  | "username_taken"
  | "service"
  | "captcha";

export default function LoginForm({
  linkOffer = false,
  error,
  google,
  github,
  vanitasx,
  discord,
  verifyEmail,
  startRegistration,
  application,
}: {
  linkOffer?: boolean;
  error: boolean | "existing";
  google: boolean;
  github: boolean;
  vanitasx: boolean;
  discord: boolean;
  verifyEmail: boolean;
  startRegistration: boolean;
  application?: {name:string; logo:string|null; color:string|null; host:string; query:string};
}) {
  const preferences = usePreferences();
  const { lang, en, t } = preferences;
  const [pending,setPending] = useState<ReturnType<typeof rememberSignup>>(null);
  const [register, setRegister] = useState(startRegistration);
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
    ? t("إنشاء حساب في Arab code", "Create your Arab code account")
    : t("تسجيل الدخول إلى Arab code", "Log in to Arab code");
  useEffect(() => {
    document.title = heading;
  }, [heading]);
  const messages: Record<Notice, string> = {
    captcha: t("أعد التحقق قبل تسجيل الحساب.","Complete the verification again to register."),
    mismatch: t("كلمتا المرور غير متطابقتين.", "The passwords do not match."),
    invalid: t(
      "راجع البريد واسم المستخدم وكلمة المرور. الاسم من ٣ إلى ٣٢ حرفًا أو رقمًا أو شرطة، وكلمة المرور ١٥ حرفًا على الأقل.",
      "Check your email, username (3–32 letters, numbers, hyphens or underscores) and password (15 or more characters).",
    ),
    credentials: t("بيانات الدخول غير صحيحة.", "Incorrect sign-in details."),
    username_taken: t("اسم المستخدم مستخدم بالفعل. اختار اسم تاني.", "That username is taken. Choose another one."),
    unavailable: t(
      "تعذّر إنشاء الحساب بهذه البيانات. جرّب اسمًا مختلفًا أو سجّل الدخول.",
      "Unable to register with these details. Try another username or log in.",
    ),
    limit: t(
      "محاولات كثيرة. حاول مرة أخرى بعد ١٥ دقيقة.",
      "Too many attempts. Try again in 15 minutes.",
    ),
    provider: t(
      "طريقة الدخول هذه غير مفعّلة بعد. يمكنك استخدام البريد الإلكتروني.",
      "This provider is not configured yet. You can use email instead.",
    ),
    existing: t("البريد ده مرتبط بحساب موجود. سجّل الدخول بالطريقة اللي استخدمتها قبل كده.", "This email already belongs to an account. Sign in with your original sign-in method."),
    oauth: t(
      "لم يكتمل تسجيل الدخول. تأكد من توثيق بريدك لدى المزوّد، ثم حاول مجددًا.",
      "Sign-in was not completed. Check that your provider email is verified and try again.",
    ),
    service: t(
      "الخدمة غير متاحة مؤقتًا. حاول لاحقًا.",
      "Service temporarily unavailable. Try again later.",
    ),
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
        // Only ever navigate to a configured OAuth provider.
        let target: URL | null = null;
        try {
          target = new URL(data.url);
        } catch {}
        if (!target || target.protocol !== "https:" ||
            !["accounts.google.com", "github.com", "vanitasx.com", "discord.com"].includes(target.hostname)) {
          setNotice("service");
          setBusy(false);
          return;
        }
        window.location.assign(target.href);
      }
      else window.location.replace("/" + lang + (application ? "/oauth/authorize?" + application.query : "/home"));
    } catch {
      setBusy(false);
      setNotice("service");
    }finally{
      if(action==="register"&&turnstileEnabled){setTurnstileToken("");nextChallenge(n=>n+1);}
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(register&&turnstileEnabled&&!turnstileToken){setNotice("captcha");return;}
    const field = (id: string) =>
      (event.currentTarget.elements.namedItem(id) as HTMLInputElement).value;
    const password = field(register ? "reg-password" : "login-password");
    if (register && password !== field("reg-confirm")) {
      setNotice("mismatch");
      return;
    }
    void send(register ? "register" : "login", {
      email: field(register ? "reg-email" : "login-email"),
      password,
      username: register ? field("reg-username") : "",
      turnstileToken,
    });
  }
  if (pending) return <Waiting initial={pending} />;
  return (
    <div
      lang={en ? "en" : "ar"}
      dir={en ? "ltr" : "rtl"}
      className={application ? styles.page + " " + styles.oauth : styles.page}
    >
      <LoadingMark en={lang === "en"} />
      <div className={styles.bar}>
        <a
          href={"/" + lang}
          aria-label={t("الرئيسية", "Home")}
          className={styles.mark}
        >
          <Mark />
        </a>
      </div>
      <main className={styles.card}>
        {application && <div className={styles.appBadge}>
          <OAuthAppLogo name={application.name} logo={application.logo} color={application.color}/>
        </div>}
        <h1>{heading}</h1>
        {application && <div className={styles.appContext}>
          {t("للمتابعة إلى", "to continue to")} <strong><bdi>{application.name}</bdi></strong>
          <small dir="ltr">{application.host}</small>
        </div>}
        <p className={styles.sub}>
          {register
            ? verifyEmail
              ? t("هنبعت لك رابط لتأكيد البريد وتفعيل الحساب.", "We’ll email you a link to activate your account.")
              : t(
                  "أدخل بياناتك لإنشاء حساب جديد. سيظل بريدك غير موثّق حاليًا.",
                  "Enter your details to get started. Your email will remain unverified for now.",
                )
            : t(
                application ? "هتراجع الصلاحيات قبل ما تشارك أي بيانات." : "أهلًا بعودتك. أدخل بياناتك للمتابعة.",
                application ? "Review permissions before sharing any data." : "Welcome back. Enter your details to continue.",
              )}
        </p>
        {linkOffer && !register && <div className={styles.linkOffer}>
          <strong>{t("عندك حساب بنفس البريد", "You already have an account with this email")}</strong>
          <p>{t("اختار الربط ثم سجّل الدخول بالطريقة الأصلية خلال 10 دقائق. استخدم نفس البريد لتفعيل الدخول عبر VanitasX على المتصفح ده.", "Select the option below and sign in with your original method within 10 minutes. Use the same email to enable VanitasX on this browser.")}</p>
          <label><input type="checkbox" checked={linkVanitas} disabled={busy} onChange={e=>setLinkVanitas(e.target.checked)}/>
            {t("ربط VanitasX على هذا المتصفح لمدة 30 يومًا، حتى بعد تسجيل الخروج", "Link VanitasX on this browser for 30 days, even after signing out")}
          </label>
        </div>}
        <div className={styles.providers}>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              google ? send("start/google", {}) : setNotice("provider")
            }
          >
            <Google />
            {register
              ? t("إنشاء حساب باستخدام Google", "Sign up with Google")
              : t("المتابعة باستخدام Google", "Continue with Google")}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              github ? send("start/github", {}) : setNotice("provider")
            }
          >
            <GitHub />
            {register
              ? t("إنشاء حساب باستخدام GitHub", "Sign up with GitHub")
              : t("المتابعة باستخدام GitHub", "Continue with GitHub")}
          </button>
          <button
            type="button"
            className={styles.discord}
            disabled={busy}
            onClick={() =>
              discord ? send("start/discord", {}) : setNotice("provider")
            }
          >
            <Discord />
            {register
              ? t("إنشاء حساب باستخدام Discord", "Sign up with Discord")
              : t("المتابعة باستخدام Discord", "Continue with Discord")}
          </button>
          {(!linkOffer || register) && <button
            type="button"
            disabled={busy}
            onClick={() =>
              vanitasx ? send("start/vanitasx", {}) : setNotice("provider")
            }
          >
            <VanitasX />
            {register
              ? t("إنشاء حساب باستخدام VanitasX", "Sign up with VanitasX")
              : t("المتابعة باستخدام VanitasX", "Continue with VanitasX")}
          </button>}
        </div>
        <div className={styles.divider}>{t("أو", "or")}</div>
        <form
          key={register ? "register" : "login"}
          id={register ? "register-form" : "login-form"}
          method="post"
          onSubmit={submit}
          aria-busy={busy}
          onInput={() => setNotice(null)}
        >
          <div className={styles.field}>
            <label htmlFor={register ? "reg-email" : "login-email"}>
              {register
                ? t("البريد الإلكتروني", "Email")
                : t("البريد الإلكتروني أو اسم المستخدم", "Email or username")}
            </label>
            <input
              required
              maxLength={254}
              type={register ? "email" : "text"}
              id={register ? "reg-email" : "login-email"}
              autoComplete={register ? "email" : "username"}
              placeholder="you@example.com"
              autoCapitalize="none"
              spellCheck={false}
              dir="auto"
            />
          </div>
          {register && (
            <div className={styles.field}>
              <label htmlFor="reg-username">
                {t("اسم المستخدم", "Username")}
              </label>
              <input
                id="reg-username"
                minLength={3}
                maxLength={32}
                required
                autoComplete="username"
                autoCapitalize="none"
                placeholder="coolhandle"
                spellCheck={false}
                dir="auto"
              />
            </div>
          )}
          <PasswordField
            id={register ? "reg-password" : "login-password"}
            label={t("كلمة المرور", "Password")}
            en={en}
            register={register}
            placeholder={
              register
                ? t("١٥ حرفًا على الأقل", "At least 15 characters")
                : "••••••••"
            }
          />
          {register && (
            <PasswordField
              id="reg-confirm"
              label={t("تأكيد كلمة المرور", "Confirm password")}
              en={en}
              register
            />
          )}
          {register && <Turnstile key={challengeRound} action="signup" en={en} onToken={setTurnstileToken} />}
          <button type="submit" disabled={busy||(register&&turnstileEnabled&&!turnstileToken)} className={styles.primary}>
            {busy
              ? t("جارٍ المتابعة…", "Please wait…")
              : register
                ? t("إنشاء حساب", "Create account")
                : t("تسجيل الدخول", "Log in")}
          </button>
        </form>
        {!register && <div className={styles.switcher}>
          <a className={styles.link} href={`/${lang}/reset-password`} target={application ? "_blank" : undefined} rel="noopener noreferrer">{t("نسيت كلمة المرور؟","Forgot password?")}</a>
        </div>}
        <div role="status" className={styles.notice}>
          {notice && withStatus(status,messages[notice])}
        </div>
        <div className={styles.switcher}>
          {register
            ? t("لديك حساب بالفعل؟", "Already have an account?")
            : t("ليس لديك حساب؟", "Don’t have an account?")}{" "}
          <button
            type="button"
            disabled={busy}
            id={register ? "show-login-btn" : "show-register-btn"}
            className={styles.link}
            onClick={() => {
              setNotice(null);
              setRegister(!register);
            }}
          >
            {register
              ? t("تسجيل الدخول", "Log in")
              : t("أنشئ حسابًا", "Create one")}
          </button>
        </div>
      </main>
      <footer className={styles.footer}>
        <p>
          <a className={styles.link} href={`/${lang}/privacy`}>
            {t("سياسة الخصوصية", "Privacy Policy")}
          </a> · <a className={styles.link} href={`/${lang}/help`}>{t("مركز المساعدة","Help center")}</a> · <a className={styles.link} href={"mailto:"+supportAddress}>{t("الدعم","Support")}</a>
        </p>
        <p dir="ltr">© 2026 Bmg, Inc.</p>
      </footer>
    </div>
  );
}
