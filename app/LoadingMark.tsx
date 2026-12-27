"use client";
import { useState, type ReactNode } from "react";
import { Mark } from "./Preferences";
export default function LoadingMark({
  en,
  pending = false,
  children,
}: {
  en: boolean;
  pending?: boolean;
  children?: ReactNode;
}) {
  const [ready, setReady] = useState(false);
  const [wasPending, setWasPending] = useState(pending);
  if (pending !== wasPending) {
    setWasPending(pending);
    if (!pending) setReady(true);
  }
  if (ready) return null;
  return (
    <div
      className="loadingMark"
      role="status"
      aria-label={en ? "Loading Arab code" : "جارٍ تحميل Arab code"}
    >
      <div>
        {children ?? <Mark />}
      </div>
    </div>
  );
}
