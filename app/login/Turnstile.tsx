"use client";
import { useEffect, useRef } from "react";

type TurnstileApi = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

// Renders nothing until NEXT_PUBLIC_TURNSTILE_SITE_KEY is configured at
// build time. The server completes validation only when
// TURNSTILE_SECRET_KEY is set (see lib/auth/captcha.ts); deploy both together.
export default function Turnstile({ onToken }: { onToken: (token: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const callbackRef = useRef(onToken);
  callbackRef.current = onToken;
  const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

  useEffect(() => {
    if (!siteKey || !ref.current) return;
    let widgetId = "";
    const render = () => {
      if (!window.turnstile || !ref.current || widgetId) return;
      try {
        widgetId = window.turnstile.render(ref.current, {
          sitekey: siteKey,
          callback: (t: string) => callbackRef.current(t),
          "error-callback": () => callbackRef.current(""),
          "expired-callback": () => callbackRef.current(""),
        });
      } catch {}
    };
    if (window.turnstile) {
      render();
    } else if (!document.getElementById("cf-turnstile-script")) {
      const script = document.createElement("script");
      script.id = "cf-turnstile-script";
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js";
      script.async = true;
      script.onload = render;
      document.head.appendChild(script);
    } else {
      const timer = setInterval(() => {
        if (window.turnstile) {
          clearInterval(timer);
          render();
        }
      }, 200);
      return () => clearInterval(timer);
    }
    return () => {
      try {
        if (widgetId && window.turnstile) window.turnstile.remove(widgetId);
      } catch {}
    };
  }, [siteKey]);

  if (!siteKey) return null;
  return <div ref={ref} />;
}
