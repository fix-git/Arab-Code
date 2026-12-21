// Keep Markdown images and the page's Content Security Policy in sync.
export const bioImageOrigins = [
  "https://img.shields.io",
  "https://api.star-history.com",
  "https://streak-stats.demolab.com",
  "https://github-readme-activity-graph.vercel.app",
  "https://capsule-render.vercel.app",
  "https://skillicons.dev",
  "https://komarev.com/ghpvc/",
  "https://i.ibb.co",
  "https://raw.githubusercontent.com",
  "https://user-images.githubusercontent.com",
  "https://avatars.githubusercontent.com",
  "https://camo.githubusercontent.com",
  "https://github.com/user-attachments/assets/",
];

export function bioImageSource(raw: string | undefined) {
  if (!raw || raw.length > 2048 || /[\u0000-\u0020\u007f]/u.test(raw)) return;
  // The only local image namespace is the deployed application's public/assets.
  // Never resolve against the profile route, accept percent-encoding/traversal,
  // or turn the site's other endpoints into image destinations.
  const asset = raw.match(/^(?:\.\/|\/)?assets\/((?:[a-z0-9_-]+\/)*[a-z0-9_-][a-z0-9_.-]*\.svg)$/i);
  if (asset) return "/assets/" + asset[1];
  try {
    const url = new URL(raw);
    if (url.protocol !== "https:" || url.username || url.password) return;
    if (bioImageOrigins.some(origin => url.origin === origin ||
        (origin.endsWith("/") && url.href.startsWith(origin)))) return url.href;
  } catch {}
}
