import { oauthEnabled } from "../../../../../lib/auth/oauth-provider";
import { json, noStore } from "../../../../../lib/auth/session";
import { store } from "../../../../../lib/auth/store";
import { photoIdPattern } from "../../../../../lib/profile-photo-path";
import { readPhoto } from "../../../../../lib/supabase-profile-media";

export const runtime = "nodejs";
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const missing = () => json({ error: "not_found" }, 404);
  if (!oauthEnabled() || !photoIdPattern.test(id)) return missing();
  try {
    const exists = () => store({ op: "oauthLogoExists", image: id });
    if (!await exists()) return missing();
    const bytes = await readPhoto(id);
    if (!bytes || !await exists()) return missing();
    return new Response(new Uint8Array(bytes), {
      headers: { ...noStore, "Content-Type": "image/webp", "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox" }
    });
  } catch { return json({ error: "temporarily_unavailable" }, 503); }
}
