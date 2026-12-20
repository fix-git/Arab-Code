import type { MetadataRoute } from "next";
import { siteHost, siteOrigin } from "../lib/site";

// Private/app areas that must stay out of search indexes (their pages also
// carry noindex metadata as defense in depth). Public content — home,
// privacy, help, profiles (/u) and works (/work) — stays crawlable.
const PRIVATE_AREAS = [
  "account", "settings", "workspace", "studio", "create", "saved",
  "notifications", "appeals", "edit-profile", "admin", "pricing",
  "activate", "check-email", "reset-password", "oauth", "ai", "login",
] as const;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/api/",
          ...(["ar", "en"] as const).flatMap((lang) =>
            PRIVATE_AREAS.map((area) => `/${lang}/${area}`),
          ),
        ],
      },
    ],
    sitemap: siteOrigin + "/sitemap.xml",
    host: siteHost,
  };
}
