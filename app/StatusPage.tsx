"use client";
import { useEffect, useState } from "react";
import { House, RotateCw, LogIn } from "lucide-react";
import { failureStatus, statusCopy } from "../lib/error-status";
import styles from "./status.module.css";

type Props = {
  lang: "ar" | "en";
  status: number;
  title?: string;
  hint?: string;
  reset?: () => void;
};

export function StatusPage({ lang, status, title, hint, reset }: Props) {
  const en = lang === "en";
  const code = failureStatus(status);
  const copy = statusCopy(code, en);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  const disconnected = offline && !!reset;
  const retry = !!reset || code >= 500 || code === 408 || code === 429;
  const home = "/" + lang;
  return (
    <main className={styles.page} lang={lang} dir={en ? "ltr" : "rtl"}>
      <section className={styles.content} aria-labelledby="status-title">
        <a className={styles.brand} href={home} dir="ltr">
          <img src="/arab-code-email-mark.png" width="31" height="31" alt="" />
          Arab code
        </a>
        <div className={styles.number} dir="ltr" data-status={disconnected ? "offline" : code}>
          {disconnected ? "Offline" : code}
        </div>
        <h1 id="status-title">
          {disconnected ? (en ? "You’re offline" : "الاتصال مقطوع") : title || copy.title}
        </h1>
        <p>
          {disconnected
            ? en
              ? "Reconnect and try again."
              : "راجع اتصالك بالإنترنت وحاول تاني."
            : hint || copy.hint}
        </p>
        <div className={styles.actions}>
          {code === 401 ? (
            <a href={home + "/login"}>
              <LogIn aria-hidden />
              {en ? "Sign in" : "تسجيل الدخول"}
            </a>
          ) : (
            retry && (
              <button type="button" onClick={reset ?? (() => window.location.reload())}>
                <RotateCw aria-hidden />
                {en ? "Try again" : "حاول مرة أخرى"}
              </button>
            )
          )}
          <a href={home}>
            <House aria-hidden />
            {en ? "Home" : "الرئيسية"}
          </a>
          {!retry && code !== 401 && <a href={home + "/help"}>{en ? "Help center" : "مركز المساعدة"}</a>}
        </div>
      </section>
    </main>
  );
}
