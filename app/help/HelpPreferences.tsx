"use client";
import { Globe, Moon, Sun } from "lucide-react";
import { usePreferences } from "../Preferences";
export function HelpPreferences() {
  const {en,t,theme,toggleLanguage,toggleTheme}=usePreferences();
  return <>
    <button className="hc-square" type="button" aria-label={en?"العربية":"English"} onClick={toggleLanguage}><Globe aria-hidden /></button>
    <button className="hc-square" type="button" aria-label={t("تبديل السمة","Toggle theme")} onClick={toggleTheme}>{theme==="dark"?<Sun aria-hidden />:<Moon aria-hidden />}</button>
  </>;
}
