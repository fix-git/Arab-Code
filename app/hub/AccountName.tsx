"use client";

import { usePreferences } from "../Preferences";
import "./account-name.css";

type Verification = "none" | "standard" | "pro";

/** Give the mark a physical left position in both RTL and LTR. Never pass a handle fallback with a verification value. */
export function AccountName({ name, verification }: { name: string; verification?: Verification }) {
  const { t } = usePreferences(false);
  if (verification !== "standard" && verification !== "pro") return name;
  const label = verification === "pro" ? t("موثّق برو", "Pro verified") : t("موثّق", "Verified");
  return (
    <span className="ac-account-name">
      <span className="ac-verification-mark" data-verification={verification} role="img" aria-label={label} title={label} />
      <bdi className="ac-account-name-value" dir="auto">{name}</bdi>
    </span>
  );
}
