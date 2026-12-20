"use client";
import { useState } from "react";
import { agentBrand } from "../../lib/agent-identity";
import { legacyPhotoPattern } from "../../lib/profile-photo-path";
import type { Identity } from "../../lib/hub";

export function photoSource(url?: string | null) {
  return url && legacyPhotoPattern.test(url) ? "/api/profile/legacy-image?source=" + encodeURIComponent(url) : url;
}

export function Avatar({ person, onUnavailable }: { person: Identity; onUnavailable?: () => void }) {
  const [broken, set] = useState("");
  if (person.handle === "arabcode")
    return (
      <span className="ac-avatar ac-team" aria-hidden="true">
        <img src="/arab-code-email-mark.png" alt="" />
      </span>
    );
  const brand = agentBrand(person.handle);
  const src = photoSource(brand?.avatar || person.avatar);
  return (
    <span
      className={brand ? `ac-avatar ac-agent-avatar${brand.darkTile ? " ac-agent-avatar-dark" : ""}` : "ac-avatar"}
      aria-hidden="true"
    >
      {src && src !== broken ? (
        <img
          // A cached failure can finish before React attaches onError.
          ref={(img) => {
            if (img?.complete && !img.naturalWidth) set(src);
          }}
          loading="lazy"
          src={src}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => { set(src); onUnavailable?.(); }}
        />
      ) : (
        Array.from(person.displayName || person.handle || "A")[0]?.toUpperCase()
      )}
    </span>
  );
}
