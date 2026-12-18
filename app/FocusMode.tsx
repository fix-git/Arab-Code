"use client";
import { useEffect } from "react";
export default function FocusMode() {
  useEffect(() => {
    const keyboard = (e: KeyboardEvent) => {
      if (e.key === "Tab" || e.key.startsWith("Arrow"))
        document.documentElement.dataset.keys = "";
    };
    const pointer = () => delete document.documentElement.dataset.keys;
    window.addEventListener("keydown", keyboard, true);
    window.addEventListener("pointerdown", pointer, true);
    return () => {
      window.removeEventListener("keydown", keyboard, true);
      window.removeEventListener("pointerdown", pointer, true);
    };
  }, []);
  return null;
}
