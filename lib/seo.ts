import type { Metadata } from "next";
import { siteOrigin } from "./site";

export type SeoLang = "ar" | "en";
export const seoLangs: SeoLang[] = ["ar", "en"];
export const seoSiteName = "Arab Code";

export const seoDescriptions: Record<SeoLang, string> = {
  ar: "جرّب أمثلة برمجية في المتصفح، وانشر مشاريع الويب ومقتطفات الكود على عرب كود. أنشئ ملفك كمطوّر وناقش أعمالك مع مجتمع المطورين العرب.",
  en: "Run code examples in your browser, publish web projects and snippets, and build your developer profile. Get feedback from the Arab Code community.",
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
export function seoAlternates(lang: SeoLang, pathFor: (lang: SeoLang) => string) {
  const ar = seoUrl(pathFor("ar"));
  const en = seoUrl(pathFor("en"));
  return {
    canonical: lang === "ar" ? ar : en,
    languages: { ar, en, "x-default": ar },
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
      ? seoAlternates(lang, pathFor)
      : { canonical: url },
    openGraph: {
      type,
      siteName: seoSiteName,
      locale: lang === "en" ? "en_US" : "ar_EG",
      alternateLocale: lang === "en" ? "ar_EG" : "en_US",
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

/** Serialize JSON-LD safely even when values contain user text (`</script>`). */
export function ldJson(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

function absoluteUrl(url: string): string {
  return /^https?:\/\//.test(url) ? url : seoUrl(url);
}

export function breadcrumbLd(items: { name: string; path: string }[]): Record<string, unknown> {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: seoUrl(item.path),
    })),
  };
}

export function articleLd(input: {
  lang: SeoLang;
  title: string;
  description: string;
  path: string;
}): Record<string, unknown> {
  return {
    "@type": "Article",
    headline: input.title,
    description: input.description,
    inLanguage: input.lang,
    mainEntityOfPage: seoUrl(input.path),
    author: { "@id": seoUrl("/#organization") },
    publisher: { "@id": seoUrl("/#organization") },
  };
}

export function workLd(input: {
  kind?: string;
  lang: SeoLang;
  id: string;
  title: string;
  summary: string;
  tech: string;
  handle: string;
  updated?: number;
}): Record<string, unknown> {
  const date = input.updated && input.updated > 0
    ? new Date(input.updated > 1e12 ? input.updated : input.updated * 1000)
    : null;
  const type = input.kind === "post" ? "SocialMediaPosting"
    : input.kind === "product" ? "CreativeWork" : "SoftwareSourceCode";
  return {
    "@type": type,
    name: input.title,
    description: input.summary || undefined,
    programmingLanguage: type === "SoftwareSourceCode" ? input.tech || undefined : undefined,
    inLanguage: input.lang,
    url: seoUrl(`/${input.lang}/work/${input.id}`),
    mainEntityOfPage: seoUrl(`/${input.lang}/work/${input.id}`),
    ...(date && !Number.isNaN(date.getTime()) ? { dateModified: date.toISOString() } : {}),
    author: {
      "@type": "Person",
      name: input.handle,
      url: seoUrl(`/${input.lang}/u/${input.handle}`),
    },
    publisher: { "@id": seoUrl("/#organization") },
  };
}

export function profileLd(input: {
  lang: SeoLang;
  handle: string;
  displayName?: string;
  bio?: string;
  image?: string | null;
}): Record<string, unknown> {
  return {
    "@type": "ProfilePage",
    url: seoUrl(`/${input.lang}/u/${input.handle}`),
    inLanguage: input.lang,
    mainEntity: {
      "@type": "Person",
      name: input.displayName || input.handle,
      alternateName: input.handle,
      url: seoUrl(`/${input.lang}/u/${input.handle}`),
      ...(input.bio ? { description: input.bio.slice(0, 500) } : {}),
      ...(input.image ? { image: absoluteUrl(input.image) } : {}),
    },
  };
}

/** Collapse arbitrary user text into a safe meta description (≤160 chars). */
export function seoDescription(text: string | undefined | null, fallback: string): string {
  const clean = (text || "").replace(/\s+/g, " ").trim();
  if (!clean) return fallback;
  return clean.length > 160 ? clean.slice(0, 157).trimEnd() + "…" : clean;
}
