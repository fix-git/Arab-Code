import { json, noStore } from "../../../../../lib/auth/session";
import { store } from "../../../../../lib/auth/store";
import { photoIdPattern } from "../../../../../lib/profile-photo-path";
import { readPhoto } from "../../../../../lib/supabase-profile-media";
import { photoDelivery } from "../../../../../lib/photo-delivery";

const deliver = photoDelivery(id => store<boolean>({ op: "storedPhotoExists", id }), readPhoto);

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!photoIdPattern.test(id)) return json({ error: "missing" }, 404);
  try {
    const bytes = await deliver(id);
    if (!bytes) return json({ error: "missing" }, 404);
    return new Response(new Uint8Array(bytes), {
      headers: { ...noStore, "Content-Type": "image/webp", "Content-Length": String(bytes.length),
        "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" },
    });
  } catch {
    return json({ error: "service" }, 503);
  }
}
