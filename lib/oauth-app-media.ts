export const oauthAppLimit = 3;
export const logoMaxBytes = 1024 * 1024;
export const logoMaxPixels = 12_000_000;
export const logoTypes = ["image/png", "image/jpeg", "image/webp", "image/gif"];
export const defaultLogoColor = "#faf7f3";
export function appLogoColor(value: unknown): string | null {
  return typeof value === "string" && /^#[a-f0-9]{6}$/i.test(value) ? value.toLowerCase() : null;
}
