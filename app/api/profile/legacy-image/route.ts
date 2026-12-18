import { type NextRequest } from "next/server";
import { store } from "../../../../lib/auth/store";
import { legacyPhotoPattern } from "../../../../lib/profile-photo-path";
import { readHostedPhoto } from "../../../../lib/legacy-profile-photo";

const missing = () => new Response(null, {
  status: 404, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
});

export async function GET(req: NextRequest) {
  const url = req.nextUrl.searchParams.get("source") ?? "";
  if (url.length > 512 || !legacyPhotoPattern.test(url)) return missing();
  try {
    // Only links already published as public profile photos can be retrieved.
    if (!(await store<boolean>({ op: "legacyPhotoExists", url }))) return missing();
    const photo = await readHostedPhoto(url);
    if (!photo) return missing();
    return new Response(new Uint8Array(photo.bytes), { headers: {
      "Content-Type": photo.type,
      "Content-Length": String(photo.bytes.length),
      "Cache-Control": "private, max-age=60",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
    } });
  } catch {
    return missing();
  }
}
