import type { MetadataRoute } from "next";
import { logoUrl } from "../lib/logo";
import { seoDescriptions } from "../lib/seo";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Arab Code | عرب كود",
    short_name: "Arab Code",
    description: seoDescriptions.ar,
    id: "/ar",
    start_url: "/ar",
    scope: "/",
    display: "standalone",
    background_color: "#0e1420",
    theme_color: "#0e1420",
    lang: "ar",
    icons: [
      { src: logoUrl("light"), sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: logoUrl("dark"), sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  };
}
