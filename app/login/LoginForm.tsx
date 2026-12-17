"use client";
import { useEffect, useState, type FormEvent } from "react";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { Mark, PreferenceButtons, usePreferences } from "../Preferences";
import { GitHub, Google } from "./Providers";
import styles from "./login.module.css";

type Notice =
  | "login"
  | "register"
  | "provider"
  | "reset"
  | "passkey"
  | "terms"
  | "privacy"
  | "mismatch";

function PasswordField({
  id,
  label,
  register,
  placeholder,
  forgot,
  en,
}: {
  id: string;
  label: string;
  register: boolean;
  placeholder?: string;
  forgot?: () => void;
  en: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div className={styles.field}>
      <div className={styles.row}>
        <label htmlFor={id}>{label}</label>
        {forgot && (
          <button type="button" className={styles.link} onClick={forgot}>
            {en ? "Forgot password?" : "نسيت كلمة المرور؟"}
          </button>
        )}
      </div>
      <div className={styles.secret}>
        <input
          id={id}
          required
          type={visible ? "text" : "password"}
          minLength={register ? 8 : undefined}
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

export default function LoginForm() {
  const preferences = usePreferences();
  const { en, dark, t } = preferences;
  const [register, setRegister] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const heading = register
    ? t("إنشاء حساب في Arab code", "Create your Arab code account")
    : t("تسجيل الدخول إلى Arab code", "Log in to Arab code");
  useEffect(() => {
    document.title = heading;
  }, [heading]);
  const messages: Record<Notice, string> = {
    mismatch: t("كلمتا المرور غير متطابقتين.", "The passwords do not match."),
    login: t(
      "تسجيل الدخول غير متاح بعد. لم تُرسل بياناتك.",
      "Sign-in is not connected yet. Your details were not sent.",
    ),
    register: t(
      "إنشاء الحسابات غير متاح بعد. لم يُرسل رمز تحقق.",
      "Registration is not connected yet. No code was sent.",
    ),
    provider: t(
      "تسجيل الدخول بحساب خارجي غير متاح بعد.",
      "Social sign-in is not available yet.",
    ),
    reset: t(
      "استعادة كلمة المرور غير متاحة بعد.",
      "Password recovery is not available yet.",
    ),
    passkey: t(
      "تسجيل الدخول بمفتاح مرور غير متاح بعد.",
      "Passkey sign-in is not available yet.",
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
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (register) {
      const fields = event.currentTarget.elements;
      const password = fields.namedItem("reg-password") as HTMLInputElement;
      const confirm = fields.namedItem("reg-confirm") as HTMLInputElement;
      if (password.value !== confirm.value) {
        setNotice("mismatch");
        confirm.focus();
        return;
      }
    }
    // The static site has no identity provider yet. Never send or persist credentials.
    setNotice(register ? "register" : "login");
  }
  return (
    <div
      lang={en ? "en" : "ar"}
      dir={en ? "ltr" : "rtl"}
      className={styles.page + (dark ? " dark" : "")}
    >
      <div className={styles.bar}>
        <a href="/" aria-label={t("الرئيسية", "Home")} className={styles.mark}>
          <Mark />
        </a>
        <div className={styles.settings}>
          <PreferenceButtons preferences={preferences} />
        </div>
      </div>
      <main className={styles.card}>
        <h1>{heading}</h1>
        <p className={styles.sub}>
          {register
            ? t(
                "أدخل بياناتك لإنشاء حساب جديد.",
                "Enter your details to get started.",
              )
            : t(
                "أهلًا بعودتك. أدخل بياناتك للمتابعة.",
                "Welcome back. Enter your details to continue.",
              )}
        </p>
        {!register && (
          <>
            <div className={styles.providers}>
              <button type="button" onClick={() => setNotice("provider")}>
                <Google />
                {t("المتابعة باستخدام Google", "Continue with Google")}
              </button>
              <button type="button" onClick={() => setNotice("provider")}>
                <GitHub />
                {t("المتابعة باستخدام GitHub", "Continue with GitHub")}
              </button>
            </div>
            <div className={styles.divider}>{t("أو", "or")}</div>
          </>
        )}
        <form
          key={register ? "register" : "login"}
          id={register ? "register-form" : "login-form"}
          onSubmit={submit}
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
                ? t("٨ أحرف على الأقل", "At least 8 characters")
                : "••••••••"
            }
            forgot={register ? undefined : () => setNotice("reset")}
          />
          {register && (
            <PasswordField
              id="reg-confirm"
              label={t("تأكيد كلمة المرور", "Confirm password")}
              en={en}
              register
            />
          )}
          <button type="submit" className={styles.primary}>
            {register
              ? t("إرسال رمز التحقق", "Send verification code")
              : t("تسجيل الدخول", "Log in")}
          </button>
        </form>
        {!register && (
          <button
            className={styles.passkey}
            type="button"
            onClick={() => setNotice("passkey")}
          >
            <KeyRound />
            {t("الدخول بمفتاح مرور", "Sign in with a passkey")}
          </button>
        )}
        <div role="status" className={styles.notice}>
          {notice && messages[notice]}
        </div>
        <div className={styles.switcher}>
          {register
            ? t("لديك حساب بالفعل؟", "Already have an account?")
            : t("ليس لديك حساب؟", "Don’t have an account?")}{" "}
          <button
            type="button"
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
