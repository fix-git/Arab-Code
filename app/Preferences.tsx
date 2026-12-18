"use client";
import { useEffect, useSyncExternalStore } from "react";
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

export type ThemePreference = "system" | "light" | "dark";
type Theme = Exclude<ThemePreference, "system">;
const themeKey = "bmg-theme";
const themeEvent = "arab-theme-change";
const systemPreference = (): ThemePreference => "system";
let transientTheme: ThemePreference | undefined;

function modeFrom(value: unknown): ThemePreference | undefined {
  return value === "light" || value === "dark" || value === "system"
    ? value
    : undefined;
}

function readTheme(): ThemePreference {
  if (typeof window === "undefined") return "system";
  if (transientTheme) return transientTheme;
  try {
    const cookie = document.cookie.match(
      /(?:^|;\s*)bmg-theme=(dark|light|system)(?:;|$)/,
    )?.[1];
    return modeFrom(cookie) ?? modeFrom(localStorage.getItem(themeKey)) ?? "system";
  } catch {
    return "system";
  }
}

function displayTheme(mode: ThemePreference) {
  const theme: Theme =
    mode === "system"
      ? matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
      : mode;
  document.documentElement.classList.toggle("dark", theme === "dark");
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (icon && icon.getAttribute("href") !== logoUrl(theme))
    icon.href = logoUrl(theme);
}

function setTheme(mode: ThemePreference) {
  if (!modeFrom(mode)) return;
  const secure = location.protocol === "https:" ? "; Secure" : "";
  transientTheme = mode;
  try {
    document.cookie =
      themeKey + "=" + mode + "; Path=/; Max-Age=31536000; SameSite=Lax" + secure;
  } catch {}
  try {
    localStorage.setItem(themeKey, mode);
  } catch {}
  displayTheme(mode);
  window.dispatchEvent(new Event(themeEvent));
}
function toggleTheme() {
  setTheme(document.documentElement.classList.contains("dark") ? "light" : "dark");
}
function subscribeTheme(callback: () => void) {
  function update(event: StorageEvent) {
    if (event.key === themeKey || event.key === null) {
      transientTheme = undefined;
      callback();
    }
  }
  window.addEventListener(themeEvent, callback);
  window.addEventListener("storage", update);
  window.addEventListener("pageshow", callback);
  return () => {
    window.removeEventListener(themeEvent, callback);
    window.removeEventListener("storage", update);
    window.removeEventListener("pageshow", callback);
  };
}
const skipThemeSubscription = () => () => {};

export function usePreferences(listen = true) {
  const lang = useParams<{ lang: string }>().lang === "en" ? "en" : "ar";
  const en = lang === "en";
  const theme = useSyncExternalStore(
    listen ? subscribeTheme : skipThemeSubscription,
    listen ? readTheme : systemPreference,
    systemPreference,
  );
  useEffect(() => {
    if (!listen) return;
    const media = matchMedia("(prefers-color-scheme: dark)");
    const restore = () => displayTheme(readTheme());
    restore();
    media.addEventListener("change", restore);
    window.addEventListener(themeEvent, restore);
    window.addEventListener("pageshow", restore);
    window.addEventListener("storage", restore);
    return () => {
      media.removeEventListener("change", restore);
      window.removeEventListener(themeEvent, restore);
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("storage", restore);
    };
  }, [listen]);
  function setLanguage(next: "ar" | "en") {
    if ((next !== "ar" && next !== "en") || next === lang) return;
    // The existing locale middleware persists this path selection as its cookie.
    window.location.assign(
      "/" + next +
        window.location.pathname.replace(/^\/(?:ar|en)(?=\/|$)/, "") +
        window.location.search +
        window.location.hash,
    );
  }
  function toggleLanguage() {
    setLanguage(en ? "ar" : "en");
  }
  const t = (ar: string, english: string) => (en ? english : ar);
  return { lang, en, t, theme, setTheme, setLanguage, toggleLanguage, toggleTheme };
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
