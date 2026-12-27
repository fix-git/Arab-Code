"use client";
import { useEffect, useState } from "react";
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
      <div className={styles.top} dir="ltr">
        <a className={styles.brand} href={home}>
          <svg width="26" height="26" viewBox="0 0 1536 1536" fill="currentColor" aria-hidden="true">
            <g transform="translate(768 768) scale(2)">
              <path d="M-355 305 L-92 -305 H92 L5 -135 L0 -146 L-193 305 Z" />
              <path d="M119 -241 L355 305 H192 L137 176 H-79 L-30 61 H88 L31.5 -71 Z" />
            </g>
          </svg>
          Arab Code
        </a>
        <a className={styles.help} href={home + "/help"}>{en ? "Help center" : "مركز المساعدة"}</a>
      </div>
      <section className={styles.content} aria-labelledby="status-title">
        <div className={styles.number} dir="ltr" data-status={disconnected ? "offline" : code}>
          {disconnected ? "Offline" : code}
        </div>
        <div className={styles.copy}>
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
              <a href={home + "/login"}>{en ? "Sign in" : "تسجيل الدخول"}</a>
            ) : retry ? (
              <button type="button" onClick={reset ?? (() => window.location.reload())}>
                {en ? "Try again" : "حاول مرة أخرى"}
              </button>
            ) : null}
            <a href={home}>{en ? "Home" : "الرئيسية"}</a>
            {!retry && code !== 401 && (
              <button type="button" onClick={() => {
                if (window.history.length > 1) window.history.back();
                else window.location.assign(home);
              }}>{en ? "Go back" : "رجوع"}</button>
            )}
          </div>
        </div>
      </section>
      <div className={styles.bottom} dir="ltr">
        <span>© 2026 Bmg, Inc.</span>
        <a href={home + "/privacy"}>{en ? "Privacy Policy" : "سياسة الخصوصية"}</a>
      </div>
    </main>
  );
}
