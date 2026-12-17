"use client";
import { useEffect, useState } from "react";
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
export function usePreferences() {
  const [en, setEn] = useState(false);
  const [dark, setDark] = useState(false);
  useEffect(() => {
    function restore() {
      try {
        setEn(localStorage.getItem("arab-lang") === "en");
        setDark(localStorage.getItem("bmg-theme") === "dark");
      } catch {}
    }
    restore();
    window.addEventListener("pageshow", restore);
    window.addEventListener("storage", restore);
    return () => {
      window.removeEventListener("pageshow", restore);
      window.removeEventListener("storage", restore);
    };
  }, []);
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "ar";
    document.documentElement.dir = en ? "ltr" : "rtl";
  }, [en]);
  function toggleLanguage() {
    setEn(!en);
    try {
      localStorage.setItem("arab-lang", en ? "ar" : "en");
    } catch {}
  }
  function toggleTheme() {
    setDark(!dark);
    try {
      localStorage.setItem("bmg-theme", dark ? "light" : "dark");
    } catch {}
  }
  const t = (ar: string, english: string) => (en ? english : ar);
  return { en, dark, t, toggleLanguage, toggleTheme };
}
export function PreferenceButtons({
  preferences,
  onLanguageChange,
}: {
  preferences: ReturnType<typeof usePreferences>;
  onLanguageChange?: () => void;
}) {
  const { en, dark, t, toggleLanguage, toggleTheme } = preferences;
  return (
    <>
      {" "}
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
        aria-label={
          dark
            ? t("الوضع الفاتح", "Light mode")
            : t("الوضع الداكن", "Dark mode")
        }
        onClick={toggleTheme}
      >
        {dark ? <Sun /> : <Moon />}
      </button>
    </>
  );
}
