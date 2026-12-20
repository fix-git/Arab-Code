import "server-only";
import type { Identity } from "../hub";
import { legacyPhotoPattern, photoId } from "../profile-photo-path";
import { siteOrigin } from "../site";
import { store } from "./store";

// Directory matches substrings. Only use the exact public profile of this account.
export async function oauthProfile(handle: string) {
  if (!handle) return;
  const rows = await store<Identity[]>({ op: "directory", term: handle });
  return rows.find(row => row.handle === handle);
}

export function publicPicture(avatar?: string | null) {
  if (!avatar) return;
  if (photoId(avatar)) return siteOrigin + avatar;
  if (legacyPhotoPattern.test(avatar))
    return siteOrigin + "/api/profile/legacy-image?source=" + encodeURIComponent(avatar);
}
