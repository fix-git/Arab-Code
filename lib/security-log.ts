// Structured security audit log (server-side only by convention: callers are
// all in server code). Never pass passwords, tokens, codes or user content
// here — only event names and coarse outcomes.
type Fields = Record<string, string | number | boolean | undefined>;

export function securityEvent(event: string, fields: Fields = {}) {
  try {
    const clean: Fields = {};
    for (const [k, v] of Object.entries(fields)) {
      if (v === undefined) continue;
      // Defensively drop anything that looks like a secret value.
      if (/password|secret|token|code|proof|hash|signature/i.test(k)) continue;
      clean[k] = typeof v === "string" ? v.slice(0, 64) : v;
    }
    console.warn(JSON.stringify({ ts: new Date().toISOString(), kind: "security", event, ...clean }));
  } catch {
    // Logging must never break the request path.
  }
}
