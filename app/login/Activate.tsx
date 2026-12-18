"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { MailCheck, MailWarning } from "lucide-react";
import { Mark } from "../Preferences";
import { PasswordField } from "./PasswordField";
import styles from "./login.module.css";

export default function Activate({ lang }: { lang: "ar" | "en" }) {
  const en = lang === "en";
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const loaded = useRef(false);
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    setToken(window.location.hash.slice(1));
    window.history.replaceState(window.history.state, "", window.location.pathname);
  }, []);

  async function activate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !token) return;
    const password = new FormData(event.currentTarget).get("password");
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      if (res.ok) {
        window.location.replace("/" + lang + "/home");
        return;
      }
      if (res.status === 410) {
        setToken("");
        return;
      }
      const message: Record<number, string> = {
        401: en ? "That password doesn’t match." : "كلمة المرور مش مطابقة.",
        409: en ? "This signup can no longer be completed. Try signing in or register again." : "التسجيل ده مش ممكن يكتمل. جرّب تسجّل دخول أو تنشئ حساب من جديد.",
        429: en ? "Too many attempts. Try again in 15 minutes." : "محاولات كتير. جرّب تاني بعد ١٥ دقيقة.",
      };
      setError(message[res.status] || (en ? "Try again shortly." : "جرّب تاني بعد شوية."));
    } catch {
      setError(en ? "Check your connection and try again." : "راجع اتصالك وحاول تاني.");
    } finally {
      setBusy(false);
    }
  }

  const invalid = token === "";
  return (
    <div className={styles.page}>
      <header className={styles.bar}>
        <Link href={"/" + lang} className={styles.mark} aria-label={en ? "Arab Code home" : "رئيسية عرب كود"}>
          <Mark />
        </Link>
      </header>
      <main className={`${styles.card} ${styles.activationCard}`}>
        <div className={styles.activationIcon} aria-hidden="true">
          {invalid ? <MailWarning /> : <MailCheck />}
        </div>
        <h1>
          {invalid
            ? (en ? "Activation link unavailable" : "رابط التفعيل مش متاح")
            : (en ? "Confirm your email" : "تأكيد البريد الإلكتروني")}
        </h1>
        <p className={styles.sub} aria-live="polite">
          {invalid
            ? (en ? "Open the link in your email. If it expired, register again to get a new one." : "افتح الرابط من رسالة التفعيل. لو مدته خلصت، سجّل تاني عشان يوصلك رابط جديد.")
            : (en ? "Enter the password you chose when you signed up to activate your Arab Code account." : "اكتب كلمة المرور اللي اخترتها وقت التسجيل عشان تفعّل حسابك على عرب كود.")}
        </p>
        {token ? (
          <form onSubmit={activate} aria-busy={busy}>
            <PasswordField
              id="activation-password"
              name="password"
              label={en ? "Password" : "كلمة المرور"}
              en={en}
              register={false}
              placeholder="••••••••"
            />
            <button type="submit" className={styles.primary} disabled={busy}>
              {busy
                ? (en ? "Activating…" : "جارٍ التفعيل…")
                : (en ? "Activate my account" : "فعّل حسابي")}
            </button>
          </form>
        ) : token === null ? (
          <p className={styles.sub} role="status">{en ? "Checking the link…" : "جارٍ التحقق من الرابط…"}</p>
        ) : null}
        {error && <p className={styles.notice} role="alert">{error}</p>}
        <div className={styles.switcher}>
          <Link href={"/" + lang + "/login"} className={styles.link}>
            {en ? "Back to login" : "العودة لتسجيل الدخول"}
          </Link>
        </div>
      </main>
      <footer className={styles.footer}>
        <Link className={styles.link} href={"/" + lang + "/privacy"}>
          {en ? "Privacy policy" : "سياسة الخصوصية"}
        </Link>
      </footer>
    </div>
  );
}
