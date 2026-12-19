"use client";
import { useState } from "react";
import styles from "../oauth-provider.module.css";

export default function OAuthAppLogo({ name, logo }: { name: string; logo?: string | null }) {
  const [failed, setFailed] = useState<string>();
  return <span className={styles.appLogo} aria-hidden="true">
    <bdi>{Array.from(name.trim())[0]?.toUpperCase() || "↗"}</bdi>
    {logo && failed !== logo &&
      /* eslint-disable-next-line @next/next/no-img-element */
      <img alt="" width={80} height={80} src={`/api/oauth/logo/${encodeURIComponent(logo)}`} onError={() => setFailed(logo)}/>}
  </span>;
}
