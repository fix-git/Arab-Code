"use client";
import { withStatus } from "../../../lib/error-status";
import LoadingMark from "../../LoadingMark";
import { useState } from "react";
import { Mark, usePreferences, forgetChats } from "../../Preferences";
import styles from "../../login/login.module.css";
type Props = {
  name: string;
  email: string;
  provider: string;
  verified: boolean;
};
export default function Account({ name, email, provider, verified }: Props) {
  const { lang, t } = usePreferences();
  const [failure,setFailure] = useState<unknown>();
  const [status, setStatus] = useState<"idle" | "pending" | "failed">("idle");
  async function logout() {
    setStatus("pending");
    try {
      const res = await fetch("/api/auth/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      if (!res.ok) throw res.status;
      forgetChats();
      window.location.replace("/" + lang);
    } catch (error) {
      setFailure(error);
      setStatus("failed");
    }
  }
  return (
    <div className={styles.page}>
      <LoadingMark en={lang === "en"} />
      <div className={styles.bar}>
        <a
          className={styles.mark}
          href={"/" + lang + "/home"}
          aria-label={t("الرئيسية", "Home")}
        >
          <Mark />
        </a>
      </div>
      <main className={styles.card}>
        <h1>{t("حسابي", "My account")}</h1>
        <div className={styles.profile}>
          <span>{t("الاسم", "Name")}</span>
          <strong dir="auto">{name}</strong>
          <span>{t("البريد الإلكتروني", "Email")}</span>
          <bdi dir="ltr">{email}</bdi>
          <span>{t("طريقة الدخول", "Sign-in method")}</span>
          <strong>
            {provider === "github"
              ? "GitHub"
              : provider === "discord"
                ? "Discord"
                : provider === "vanitasx"
                  ? "VanitasX"
                  : provider === "google"
                    ? "Google"
                    : provider === "vercel"
                      ? "Vercel"
                      : t("البريد وكلمة المرور", "Email and password")}
          </strong>
        </div>
        {!verified && (
          <p className={styles.notice}>
            {t(
              "عنوان البريد غير موثّق. لا يُستخدم لإثبات ملكية حسابات أخرى.",
              "Your email is unverified. It does not establish ownership of other accounts.",
            )}
          </p>
        )}
        <a className={styles.primary} href={"/" + lang + "/home"}>
          {t("العودة للرئيسية", "Back to home")}
        </a>
        <button
          className={styles.passkey}
          disabled={status === "pending"}
          onClick={logout}
        >
          {t("تسجيل الخروج", "Log out")}
        </button>
        {status === "failed" && (
          <p role="alert">
            {withStatus(failure,t(
              "تعذّر تسجيل الخروج. حاول مرة أخرى.",
              "Sign-out failed. Please try again.",
            ))}
          </p>
        )}
      </main>
      <footer className={styles.footer} dir="ltr">
        © 2026 Bmg, Inc.
      </footer>
    </div>
  );
}
