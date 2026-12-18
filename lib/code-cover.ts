const coverPalettes = [
  "ocean", "plum", "pine", "bronze", "wine", "navy", "slate", "berry",
] as const;

// Use the work ID, not its language or display position, so existing covers
// keep their color across reloads, filters, locales and edits.
export function codeCoverPalette(id: string) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i++)
    hash = Math.imul(hash ^ id.charCodeAt(i), 0x01000193);
  hash ^= hash >>> 16;
  return coverPalettes[(hash >>> 0) % coverPalettes.length];
}
