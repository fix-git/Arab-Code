"use client";
import { useState } from "react";
import { appLogoColor,defaultLogoColor } from "../../lib/oauth-app-media";
import styles from "../oauth-provider.module.css";

export default function OAuthAppLogo({ name, logo,color }: { name: string; logo?: string | null;color?:string|null }) {
  const [failed, setFailed] = useState<string>();
  const show=!!logo&&logo!==failed;
  return <span className={`${styles.appLogo}${show?" "+styles.framedLogo:""}`} style={show?{backgroundColor:appLogoColor(color)??defaultLogoColor}:undefined} aria-hidden="true">
    {!show&&<bdi>{Array.from(name.trim())[0]?.toUpperCase() || "↗"}</bdi>}
    {show &&
      /* eslint-disable-next-line @next/next/no-img-element */
      <img ref={img=>{if(img?.complete && !img.naturalWidth)setFailed(logo!);}} alt="" width={80} height={80} src={`/api/oauth/logo/${encodeURIComponent(logo!)}`} onError={() => setFailed(logo!)}/>}
  </span>;
}
