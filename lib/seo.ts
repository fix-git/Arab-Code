import type { Metadata } from "next";
import { siteOrigin } from "./site";

export type SeoLang = "ar" | "en";
export const seoLangs: SeoLang[] = ["ar", "en"];
export const seoSiteName = "Arab Code";

export const seoDescriptions: Record<SeoLang, string> = {
  ar: "انشر مشاريعك، شارك أكوادك، وتعلّم من تجارب مطورين عرب في Arab Code — مجتمع المطورين العرب للبرمجة والمشاريع المفتوحة.",
  en: "Publish your projects, share your code, and learn from Arab developers on Arab Code — the Arab developer community for programming and open projects.",
};

export const seoKeywords: Record<SeoLang, string[]> = {
  ar: ["عرب كود", "برمجة", "مطورين عرب", "مشاريع برمجية", "كود مفتوح", "تعلم البرمجة", "Arab Code", "مجتمع المطورين"],
  en: ["Arab Code", "Arab developers", "programming community", "open source projects", "code sharing", "learn programming", "developers directory"],
};

/** Absolute URL on the canonical host. `path` must start with `/`. */
export function seoUrl(path: string): string {
  return siteOrigin + (path.startsWith("/") ? path : "/" + path);
}

/** Localized URL for the same logical path in the other language. */
export function seoAlternates(pathFor: (lang: SeoLang) => string): Metadata["alternates"] {
  return {
    canonical: seoUrl(pathFor("ar")),
    languages: {
      ar: seoUrl(pathFor("ar")),
      en: seoUrl(pathFor("en")),
      "x-default": seoUrl(pathFor("ar")),
    },
  };
}

type SeoInput = {
  lang: SeoLang;
  /** Full display title including the brand suffix (used as-is, absolute). */
  title: string;
  description: string;
  /** Canonical path in the current language, e.g. `/ar/help`. */
  path: string;
  /** Build the path for a given language (for hreflang alternates). */
  pathFor?: (lang: SeoLang) => string;
  image?: string;
  noindex?: boolean;
  type?: "website" | "article" | "profile";
};

/** Consistent title/description/canonical/OpenGraph/Twitter metadata. */
export function seoMetadata({
  lang,
  title,
  description,
  path,
  pathFor,
  image,
  noindex = false,
  type = "website",
}: SeoInput): Metadata {
  const url = seoUrl(path);
  const ogImage = image || `/tour/${lang}.webp`;
  return {
    title: { absolute: title },
    description,
    keywords: seoKeywords[lang],
    alternates: pathFor
      ? seoAlternates(pathFor)
      : { canonical: url },
    openGraph: {
      type,
      siteName: seoSiteName,
      locale: lang === "en" ? "en_US" : "ar_EG",
      url,
      title,
      description,
      images: [{ url: ogImage, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImage],
    },
    robots: noindex
      ? { index: false, follow: false }
      : {
          index: true,
          follow: true,
          googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
        },
  };
}

/** Collapse arbitrary user text into a safe meta description (≤160 chars). */
export function seoDescription(text: string | undefined | null, fallback: string): string {
  const clean = (text || "").replace(/\s+/g, " ").trim();
  if (!clean) return fallback;
  return clean.length > 160 ? clean.slice(0, 157).trimEnd() + "…" : clean;
}
