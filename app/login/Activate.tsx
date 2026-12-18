"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import styles from "./login.module.css";

export default function Activate({ lang }: { lang: "ar" | "en" }) {
  const en = lang === "en";
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const loaded = useRef(false);
  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    setLink(window.location.hash.slice(1));
    window.history.replaceState(window.history.state, "", window.location.pathname);
  }, []);
  return (
    <div className={styles.page}>
      <main className={styles.card}>
        <h1>{en ? "Confirm your email" : "تأكيد البريد الإلكتروني"}</h1>
        {link === "" ? (
          <p>{en ? "Open the original link from your email." : "افتح الرابط الأصلي من رسالة التفعيل."}</p>
        ) : link ? (
          <form onSubmit={async (event) => {
            event.preventDefault();
            if (busy) return;
            const password = new FormData(event.currentTarget).get("password");
            setBusy(true);
            setError("");
            try {
              const res = await fetch("/api/auth/activate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token: link, password }),
              });
              if (res.ok) {
                window.location.replace("/" + lang + "/home");
                return;
              }
              const message: Record<number, string> = {
                401: en ? "That password doesn’t match." : "كلمة المرور مش مطابقة.",
                409: en ? "This signup can no longer be completed. Try signing in or register again." : "التسجيل ده مش ممكن يكتمل. جرّب تسجّل دخول أو تنشئ حساب من جديد.",
                410: en ? "This link is invalid or expired. Register again for a new link." : "الرابط غير صالح أو منتهي. سجّل من جديد عشان يوصلك رابط تاني.",
                429: en ? "Too many attempts. Try again in 15 minutes." : "محاولات كتير. جرّب تاني بعد ١٥ دقيقة.",
              };
              setError(message[res.status] || (en ? "Try again shortly." : "جرّب تاني بعد شوية."));
            } catch {
              setError(en ? "Check your connection and try again." : "راجع اتصالك وحاول تاني.");
            } finally {
              setBusy(false);
            }
          }}>
            <p>{en ? "Enter the password you chose when you signed up." : "اكتب كلمة المرور اللي اخترتها وقت التسجيل."}</p>
            <div className={styles.field}>
              <label htmlFor="activation-password">{en ? "Password" : "كلمة المرور"}</label>
              <input id="activation-password" name="password" type="password"
                autoComplete="current-password" maxLength={128} required />
            </div>
            <button type="submit" className={styles.submit} disabled={busy}>
              {en ? "Activate account" : "فعّل الحساب"}
            </button>
          </form>
        ) : null}
        {error && <p role="alert">{error}</p>}
        <Link href={"/" + lang + "/login"}>{en ? "Back to login" : "العودة لتسجيل الدخول"}</Link>
      </main>
    </div>
  );
}
