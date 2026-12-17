"use client";
import LoadingMark from "../LoadingMark";
import { useEffect, useState, type FormEvent } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Mark, usePreferences } from "../Preferences";
import { GitHub, Google } from "./Providers";
import styles from "./login.module.css";

type Notice =
  | "invalid"
  | "mismatch"
  | "credentials"
  | "provider"
  | "oauth"
  | "limit"
  | "unavailable"
  | "service"
  | "terms"
  | "privacy";

function PasswordField({
  id,
  label,
  register,
  placeholder,
  en,
}: {
  id: string;
  label: string;
  register: boolean;
  placeholder?: string;
  en: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className={styles.field}>
      <div className={styles.row}>
        <label htmlFor={id}>{label}</label>
      </div>
      <div className={styles.secret}>
        <input
          id={id}
          required
          type={visible ? "text" : "password"}
          minLength={register ? 15 : undefined}
          maxLength={128}
          autoComplete={register ? "new-password" : "current-password"}
          placeholder={placeholder}
        />
        <button
          type="button"
          className={styles.reveal}
          aria-label={
            en
              ? visible
                ? "Hide password"
                : "Show password"
              : visible
                ? "إخفاء كلمة المرور"
                : "إظهار كلمة المرور"
          }
          aria-controls={id}
          onClick={() => setVisible(!visible)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </button>
      </div>
    </div>
  );
}

export default function LoginForm({
  error,
  google,
  github,
}: {
  error: boolean;
  google: boolean;
  github: boolean;
}) {
  const preferences = usePreferences();
  const { lang, en, t } = preferences;
  const [register, setRegister] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(error ? "oauth" : null);
  const [busy, setBusy] = useState(false);
  const heading = register
    ? t("إنشاء حساب في Arab code", "Create your Arab code account")
    : t("تسجيل الدخول إلى Arab code", "Log in to Arab code");
  useEffect(() => {
    document.title = heading;
  }, [heading]);
  const messages: Record<Notice, string> = {
    mismatch: t("كلمتا المرور غير متطابقتين.", "The passwords do not match."),
    invalid: t(
      "راجع البريد واسم المستخدم وكلمة المرور. الاسم من ٣ إلى ٣٢ حرفًا أو رقمًا أو شرطة، وكلمة المرور ١٥ حرفًا على الأقل.",
      "Check your email, username (3–32 letters, numbers, hyphens or underscores) and password (15 or more characters).",
    ),
    credentials: t("بيانات الدخول غير صحيحة.", "Incorrect sign-in details."),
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
    oauth: t(
      "لم يكتمل تسجيل الدخول. تأكد من توثيق بريدك لدى المزوّد، ثم حاول مجددًا.",
      "Sign-in was not completed. Check that your provider email is verified and try again.",
    ),
    service: t(
      "الخدمة غير متاحة مؤقتًا. حاول لاحقًا.",
      "Service temporarily unavailable. Try again later.",
    ),
    terms: t(
      "شروط الاستخدام غير منشورة بعد.",
      "The terms have not been published yet.",
    ),
    privacy: t(
      "سياسة الخصوصية غير منشورة بعد.",
      "The privacy policy has not been published yet.",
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
        body: JSON.stringify({ ...body, lang }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice(Object.hasOwn(messages, data.error) ? data.error : "service");
        setBusy(false);
        return;
      }
      if (action.startsWith("start/")) window.location.assign(data.url);
      else window.location.replace("/" + lang + "/account");
    } catch {
      setBusy(false);
      setNotice("service");
    }
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
    });
  }
  return (
    <div
      lang={en ? "en" : "ar"}
      dir={en ? "ltr" : "rtl"}
      className={styles.page}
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
        <h1>{heading}</h1>
        <p className={styles.sub}>
          {register
            ? t(
                "أدخل بياناتك لإنشاء حساب جديد. سيظل بريدك غير موثّق حاليًا.",
                "Enter your details to get started. Your email will remain unverified for now.",
              )
            : t(
                "أهلًا بعودتك. أدخل بياناتك للمتابعة.",
                "Welcome back. Enter your details to continue.",
              )}
        </p>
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
          <button type="submit" disabled={busy} className={styles.primary}>
            {busy
              ? t("جارٍ المتابعة…", "Please wait…")
              : register
                ? t("إنشاء حساب", "Create account")
                : t("تسجيل الدخول", "Log in")}
          </button>
        </form>
        <div role="status" className={styles.notice}>
          {notice && messages[notice]}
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
          {t("بالمتابعة، توافق على ", "By continuing, you agree to our ")}
          <button className={styles.link} onClick={() => setNotice("terms")}>
            {t("شروط الاستخدام", "Terms")}
          </button>
          {t(" و", " and ")}
          <button className={styles.link} onClick={() => setNotice("privacy")}>
            {t("سياسة الخصوصية", "Privacy policy")}
          </button>
          .
        </p>
        <p dir="ltr">© 2026 Bmg, Inc.</p>
      </footer>
    </div>
  );
}
