"use client";
import { withStatus } from "../../lib/error-status";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { MailCheck, MailWarning } from "lucide-react";
import { Mark } from "../Preferences";
import { Activated } from "./Waiting";
import { PasswordField } from "./PasswordField";
import styles from "./login.module.css";

export default function Activate({ lang }: { lang: "ar" | "en" }) {
  const en = lang === "en";
  const [token, setToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status,setStatus] = useState<number>();
  const [outcome, setOutcome] = useState<"registered" | "username" | null>(null);
  const [success,setSuccess] = useState(false);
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
    setStatus(undefined);
    try {
      const res = await fetch("/api/auth/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      if (res.ok) {
        setSuccess(true);
        setToken(null);
        try {
          const channel = new BroadcastChannel("arab-activation");
          channel.postMessage("refresh");
          channel.close();
        } catch { /* Other tabs also recheck on focus and a timer. */ }
        return;
      }
      setStatus(res.status);
      if (res.status === 410) {
        setToken("");
        return;
      }
      if (res.status === 409) {
        const body = await res.json();
        if (body.error === "already_registered" || body.error === "username_taken") {
          setOutcome(body.error === "already_registered" ? "registered" : "username");
          return;
        }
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
  const registrationHref = "/" + lang + "/login?mode=register";
  return (
    <div className={styles.page}>
      <header className={styles.bar}>
        <Link href={"/" + lang} className={styles.mark} aria-label={en ? "Arab Code home" : "رئيسية عرب كود"}>
          <Mark />
        </Link>
      </header>
      <main className={`${styles.card} ${styles.activationCard}`}>
        {success ? <Activated en={en} signedIn /> : <>
        <div className={styles.activationIcon} aria-hidden="true">
          {invalid ? <MailWarning /> : <MailCheck />}
        </div>
        {(outcome || invalid) && <strong dir="ltr">{status ?? 400}</strong>}
        <h1>
          {outcome === "registered"
            ? (en ? "This email is already registered" : "البريد ده متسجّل بالفعل")
            : outcome === "username"
              ? (en ? "Choose another username" : "اختار اسم مستخدم تاني")
              : invalid
                ? (en ? "Activation link unavailable" : "رابط التفعيل مش متاح")
                : (en ? "Confirm your email" : "تأكيد البريد الإلكتروني")}
        </h1>
        <p className={styles.sub} aria-live="polite">
          {outcome === "registered"
            ? (en ? "Sign in with the account you already have. You don’t need a new activation link." : "سجّل الدخول بالحساب الموجود. مش محتاج تطلب رابط تفعيل جديد.")
            : outcome === "username"
              ? (en ? "Someone took that username before you confirmed. Start again with another name." : "اسم المستخدم اتاخد قبل ما تأكد الحساب. سجّل من جديد باسم تاني.")
              : invalid
                ? (en ? "Open the link in your email. If it expired, register again to get a new one." : "افتح الرابط من رسالة التفعيل. لو مدته خلصت، سجّل تاني عشان يوصلك رابط جديد.")
                : (en ? "Enter the password you chose when you signed up to activate your Arab Code account." : "اكتب كلمة المرور اللي اخترتها وقت التسجيل عشان تفعّل حسابك على عرب كود.")}
        </p>
        {outcome || invalid ? (
          <Link className={styles.primary}
            href={outcome === "registered" ? "/" + lang + "/login" : registrationHref}>
            {outcome === "registered"
              ? (en ? "Log in" : "سجّل الدخول")
              : (en ? "Start registration again" : "ابدأ التسجيل من جديد")}
          </Link>
        ) : token ? (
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
        {error && <p className={styles.notice} role="alert">{withStatus(status,error)}</p>}
        {outcome !== "registered" && (
          <div className={styles.switcher}>
            <Link href={"/" + lang + "/login"} className={styles.link}>
              {en ? "Back to login" : "العودة لتسجيل الدخول"}
            </Link>
          </div>
        )}
        </>}
      </main>
      <footer className={styles.footer}>
        <Link className={styles.link} href={"/" + lang + "/privacy"}>
          {en ? "Privacy policy" : "سياسة الخصوصية"}
        </Link>
      </footer>
    </div>
  );
}
