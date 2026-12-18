"use client";
import { useEffect } from "react";
import { useParams } from "next/navigation";
import { Globe, Moon, Sun } from "lucide-react";
import { logoUrl } from "../lib/logo";

export function Mark() {
  return (
    <svg viewBox="0 0 32 32" className="arabMark" aria-hidden="true">
      <image href={logoUrl("light")} width="32" height="32" />
      <image href={logoUrl("dark")} width="32" height="32" />
    </svg>
  );
}

type Theme = "light" | "dark";
function displayTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (icon && icon.getAttribute("href") !== logoUrl(theme))
    icon.href = logoUrl(theme);
}

function applyTheme(theme: Theme) {
  displayTheme(theme);
  const secure = location.protocol === "https:" ? "; Secure" : "";
  try {
    document.cookie =
      "bmg-theme=" +
      theme +
      "; Path=/; Max-Age=31536000; SameSite=Lax" +
      secure;
  } catch {}
}
function toggleTheme() {
  const next = document.documentElement.classList.contains("dark")
    ? "light"
    : "dark";
  applyTheme(next);
  try {
    localStorage.setItem("bmg-theme", next);
  } catch {}
}
export function usePreferences(listen = true) {
  const lang = useParams<{ lang: string }>().lang === "en" ? "en" : "ar";
  const en = lang === "en";
  useEffect(() => {
    if (!listen) return;
    function restore() {
      try {
        const theme = document.cookie.match(
          /(?:^|; )bmg-theme=(dark|light)(?:;|$)/,
        )?.[1];
        if (theme === "light" || theme === "dark") {
          displayTheme(theme);
          return;
        }
        const stored = localStorage.getItem("bmg-theme");
        if (stored === "dark" || stored === "light") applyTheme(stored);
      } catch {}
    }
    function sync(event: StorageEvent) {
      if (
        event.key === "bmg-theme" &&
        (event.newValue === "dark" || event.newValue === "light")
      ) {
        displayTheme(event.newValue);
      }
    }
    restore();
    window.addEventListener("pageshow", restore);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("storage", sync);
    };
  }, [listen]);
  function toggleLanguage() {
    window.location.assign(
      (en ? "/ar" : "/en") +
        window.location.pathname.slice(3) +
        window.location.search +
        window.location.hash,
    );
  }
  const t = (ar: string, english: string) => (en ? english : ar);
  return { lang, en, t, toggleLanguage, toggleTheme };
}
export function PreferenceButtons({
  preferences,
  onLanguageChange,
}: {
  preferences: ReturnType<typeof usePreferences>;
  onLanguageChange?: () => void;
}) {
  const { en, t, toggleLanguage, toggleTheme } = preferences;
  return (
    <>
      <button
        className="languageButton"
        aria-label={en ? "العربية" : "English"}
        onClick={() => {
          toggleLanguage();
          onLanguageChange?.();
        }}
      >
        <Globe />
        {t("EN", "عربي")}
      </button>
      <button
        className="theme"
        aria-label={t(
          "تبديل الوضع الفاتح والداكن",
          "Toggle light and dark mode",
        )}
        onClick={toggleTheme}
      >
        <Sun className="sun" />
        <Moon className="moon" />
      </button>
    </>
  );
}

export function forgetChats() {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key.startsWith("arab-chat:")) sessionStorage.removeItem(key);
    }
  } catch {}
}
