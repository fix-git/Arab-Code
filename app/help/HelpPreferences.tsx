"use client";
import { Moon, Sun } from "lucide-react";
import { usePreferences } from "../Preferences";

export function HelpPreferences() {
  const {en,t,toggleLanguage,toggleTheme}=usePreferences();
  return <>
    <button className="ac-icon" type="button" aria-label={t("تبديل المظهر","Toggle theme")} onClick={toggleTheme}>
      <Sun className="ac-sun" aria-hidden/><Moon className="ac-moon" aria-hidden/>
    </button>
    <button className="ac-icon" type="button" aria-label={en?"العربية":"English"} onClick={toggleLanguage}>{en?"عربي":"EN"}</button>
  </>;
}
