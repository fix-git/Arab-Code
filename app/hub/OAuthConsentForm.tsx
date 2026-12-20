"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { statusCopy, withStatus } from "../../lib/error-status";
import styles from "../oauth-consent.module.css";

export default function OAuthConsentForm({
  fields,
  en,
  host,
}: {
  fields: Record<string, string>;
  en: boolean;
  host: string;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [ready, setReady] = useState(false);
  const pending = useRef(false);
  // The native cross-site POST redirect is blocked by form-action 'self'.
  // Don't enable the controls until the same-origin fetch handler is attached.
  useEffect(() => {
    setReady(true);
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!ready || pending.current) return;
    const form = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    const body = new URLSearchParams();
    form.forEach((value, name) => {
      if (typeof value === "string") body.append(name, value);
    });
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/oauth/authorize", {
        method: "POST",
        body,
        headers: { Accept: "application/json" },
        redirect: "error",
      });
      if (!res.ok) {
        pending.current = false;
        setBusy(false);
        const hint =
          res.status === 400
            ? en
              ? "Restart sign-in from the app."
              : "ارجع للتطبيق وابدأ تسجيل الدخول من جديد."
            : statusCopy(res.status, en).hint;
        setError(withStatus(res.status, hint));
        return;
      }
      const data = await res.json(),
        target = new URL(data.location);
      if (target.protocol !== "https:" || target.hostname !== host || target.username || target.password)
        throw Error();
      window.location.assign(target.href);
    } catch {
      pending.current = false;
      setError(
        en
          ? "Could not complete authorization. Check your connection and try again."
          : "تعذّر إكمال الطلب. راجع اتصالك وحاول تاني.",
      );
      setBusy(false);
    }
  }
  return (
    <form
      id="oauth-consent"
      action="/api/oauth/authorize"
      method="post"
      onSubmit={submit}
      className={styles.buttons}
      aria-busy={busy}
    >
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button type="submit" disabled={!ready || busy} className={styles.allow} name="decision" value="allow">
        {en ? "Allow sign-in" : "السماح بتسجيل الدخول"}
      </button>
      <button type="submit" disabled={!ready || busy} className={styles.deny} name="decision" value="deny">
        {en ? "Cancel" : "إلغاء"}
      </button>
      <noscript>
        <p className={styles.signInNote}>
          {en
            ? "Enable JavaScript to confirm or deny this request."
            : "فعّل JavaScript عشان تقدر توافق أو ترفض الطلب."}
        </p>
      </noscript>
      {error && (
        <p className={styles.signInNote} role="alert">
          {error}
        </p>
      )}
    </form>
  );
}
