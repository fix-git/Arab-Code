"use client";
import { failureStatus } from "../lib/error-status";
import { StatusPage } from "./StatusPage";

export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  // The root layout and router context may both be unavailable.
  const en = typeof window !== "undefined" && /^\/en(?:\/|$)/.test(window.location.pathname);
  const lang = en ? "en" : "ar";
  return (
    <html lang={lang} dir={en ? "ltr" : "rtl"}>
      <body style={{ margin: 0 }}>
        <StatusPage lang={lang} status={failureStatus(error)} reset={reset} />
      </body>
    </html>
  );
}
