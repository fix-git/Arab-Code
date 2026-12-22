import { oauthEnabled } from "../../../../../lib/auth/oauth-provider";
import { json, noStore } from "../../../../../lib/auth/session";
import { store } from "../../../../../lib/auth/store";
import { photoDelivery } from "../../../../../lib/photo-delivery";
import { photoIdPattern } from "../../../../../lib/profile-photo-path";
import { readPhoto } from "../../../../../lib/supabase-profile-media";

export const runtime = "nodejs";
// Same verified delivery as profile photos: authorization is rechecked on
// every request and again after the read, while concurrent and warm-instance
// requests share one Storage read instead of paying for it per request.
const deliver = photoDelivery(id => store<boolean>({ op: "oauthLogoExists", image: id }), readPhoto);

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const missing = () => json({ error: "not_found" }, 404);
  if (!oauthEnabled() || !photoIdPattern.test(id)) return missing();
  try {
    const bytes = await deliver(id);
    if (!bytes) return missing();
    return new Response(new Uint8Array(bytes), {
      headers: { ...noStore, "Content-Type": "image/webp", "Content-Length": String(bytes.length),
        "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" }
    });
  } catch { return json({ error: "temporarily_unavailable" }, 503); }
}
