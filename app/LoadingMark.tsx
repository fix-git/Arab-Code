"use client";
import { useState } from "react";
import { Mark } from "./Preferences";
export default function LoadingMark({
  en,
  pending = false,
}: {
  en: boolean;
  pending?: boolean;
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
        <Mark />
      </div>
    </div>
  );
}
