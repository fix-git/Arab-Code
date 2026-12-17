"use client";
import { useEffect } from "react";
import { useParams } from "next/navigation";
import { Globe, Moon, Sun } from "lucide-react";
export function Mark() {
  return (
    <svg viewBox="0 0 512 512" fill="currentColor" aria-hidden="true">
      <g transform="translate(256 256) scale(1.7) translate(-256 -256)">
        <polygon points="113,372 165,372 255,140 203,140" />
        <path
          fillRule="evenodd"
          d="M 267 140 L 357 372 L 305 372 L 283 316 L 199 316 Z M 241 206 L 216 272 L 266 272 Z"
        />
        <polygon points="283,140 309,140 399,372 373,372" />
      </g>
    </svg>
  );
}
type Theme = "light" | "dark";
function applyTheme(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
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
export function usePreferences() {
  const lang = useParams<{ lang: string }>().lang === "en" ? "en" : "ar";
  const en = lang === "en";
  useEffect(() => {
    function restore() {
      try {
        const theme = document.cookie.match(
          /(?:^|; )bmg-theme=(dark|light)(?:;|$)/,
        )?.[1];
        if (theme) {
          document.documentElement.classList.toggle("dark", theme === "dark");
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
        document.documentElement.classList.toggle(
          "dark",
          event.newValue === "dark",
        );
      }
    }
    restore();
    window.addEventListener("pageshow", restore);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("storage", sync);
    };
  }, []);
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
