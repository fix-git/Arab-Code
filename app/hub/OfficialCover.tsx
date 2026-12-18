"use client";

import { useId, useState } from "react";
import { Pause, Play } from "lucide-react";
import { useText } from "./Components";
import "./official-cover.css";

export function OfficialCover() {
  const { t } = useText();
  const [paused, setPaused] = useState(false);
  const id = useId();
  const grid = id + "-grid";
  const burst = id + "-burst";
  const plate = id + "-plate";
  const copper = id + "-copper";
  const action = paused ? t("تشغيل حركة الغلاف", "Play cover animation") : t("إيقاف حركة الغلاف", "Pause cover animation");

  return (
    <div className="ac-profile-cover ac-official-cover" data-paused={paused ? "" : undefined}>
      <svg className="ac-official-art" viewBox="0 0 1200 400" aria-hidden="true" focusable="false">
        <defs>
          <pattern id={grid} width="36" height="36" patternUnits="userSpaceOnUse">
            <path d="M36 0H0V36" fill="none" stroke="#fcc2a4" strokeOpacity=".13" />
            <circle cx="0" cy="0" r="1.5" fill="#ffd4bd" opacity=".3" />
          </pattern>
          <radialGradient id={burst} gradientTransform="translate(.5 .5) scale(1 .8) translate(-.5 -.5)">
            <stop stopColor="#de7048" stopOpacity=".74" />
            <stop offset="1" stopColor="#de7048" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={plate} x1="0" x2="1" y1="0" y2="1" gradientUnits="objectBoundingBox">
            <stop stopColor="#3b2528" />
            <stop offset="1" stopColor="#201b23" />
          </linearGradient>
          <linearGradient id={copper} x1="0" x2="1" y1="0" y2="1" gradientUnits="objectBoundingBox">
            <stop stopColor="#ffe3cd" />
            <stop offset=".55" stopColor="#f99d77" />
            <stop offset="1" stopColor="#a94c3b" />
          </linearGradient>
        </defs>
        <rect width="1200" height="400" fill={`url(#${grid})`} />
        <ellipse className="ac-official-glow" cx="600" cy="195" rx="555" ry="275" fill={`url(#${burst})`} />
        <g fill="none" stroke="#fbb493" strokeOpacity=".34" strokeWidth="2">
          <path d="M-40 317h212l67-67h112l62-62h466l61-61h370M-30 260h149l67-67h99l59-59h576l55-55h257M-20 373h250l63-63h98l49-49h426l65-65h270" />
          <circle cx="239" cy="250" r="5" fill="#f2a17f" />
          <circle cx="866" cy="261" r="4" fill="#f2a17f" />
        </g>
        <g className="ac-official-packet" fill="none" stroke="#ffd9c0" strokeWidth="3" strokeDasharray="13 95" strokeLinecap="round">
          <path d="M-40 317h212l67-67h112l62-62h466l61-61h370" />
          <path d="M-20 373h250l63-63h98l49-49h426l65-65h270" />
        </g>
        <g className="ac-official-plate">
          <path d="M431 79H819L749 335H360Z" fill="#160e12" fillOpacity=".55" />
          <path d="M446 69H825L752 321H375Z" fill={`url(#${plate})`} stroke={`url(#${copper})`} strokeWidth="2" />
          <path d="M466 87H800L734 301H401Z" fill="none" stroke="#f7b79b" strokeOpacity=".24" />
          <path d="M457 69h76m198 252h21l16-55" fill="none" stroke="#ffd5bf" strokeWidth="3" strokeLinecap="round" />
          <g transform="translate(600 195) scale(.176)" fill="#fff0e3">
            <path d="M-355 305 L-92 -305 H92 L5 -135 L0 -146 L-193 305 Z" />
            <path d="M119 -241 L355 305 H192 L137 176 H-79 L-30 61 H88 L31.5 -71 Z" />
          </g>
          <circle cx="698" cy="197" r="5" fill="#d67853" />
          <circle className="ac-official-signal" cx="698" cy="197" r="11" fill="none" stroke="#ffc7a8" strokeWidth="2" />
        </g>
        <g stroke="#ffd9c0" opacity=".63" strokeWidth="2.5">
          <path d="M325 89v16m-8-8h16M905 312v16m-8-8h16" />
        </g>
      </svg>
      <button type="button" className="ac-official-cover-toggle" aria-label={action} title={action}
        onClick={() => setPaused(value => !value)}>
        {paused ? <Play aria-hidden="true" /> : <Pause aria-hidden="true" />}
      </button>
    </div>
  );
}
