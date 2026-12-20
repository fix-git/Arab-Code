import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/vazirmatn";
import { logoUrl } from "../../lib/logo";
import { bioImageOrigins } from "../../lib/bio-images";
import { seoDescriptions, seoKeywords, seoSiteName, seoUrl, type SeoLang } from "../../lib/seo";
import "../home.css";
import FocusMode from "../FocusMode";

// Use the browser's theme before first paint. A valid cookie is
// authoritative; users from older releases may have only a stored mode.
const restoreTheme = `(() => {
  let mode = document.documentElement.dataset.themePreference;
  if (!mode) {
    try { mode = localStorage.getItem("bmg-theme") || ""; } catch {}
  }
  const dark = mode === "dark" || (mode !== "light" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
})();`;

type Props = { params: Promise<{ lang: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const lang: SeoLang = (await params).lang === "en" ? "en" : "ar";
  const en = lang === "en";
  const dark = (await cookies()).get("bmg-theme")?.value === "dark";
  const title = en ? "Arab Code | Arab developer community" : "Arab Code | مجتمع المطورين العرب";
  const description = seoDescriptions[lang];
  const googleVerification = process.env.GOOGLE_SITE_VERIFICATION?.trim();
  return {
    metadataBase: new URL(seoUrl("/")),
    title: { default: title, template: "%s | Arab Code" },
    description,
    keywords: seoKeywords[lang],
    authors: [{ name: seoSiteName, url: seoUrl("/") }],
    creator: seoSiteName,
    publisher: seoSiteName,
    category: "technology",
    applicationName: seoSiteName,
    referrer: "strict-origin-when-cross-origin",
    formatDetection: { email: false, telephone: false },
    openGraph: {
      type: "website",
      siteName: seoSiteName,
      locale: en ? "en_US" : "ar_EG",
      url: seoUrl("/" + lang),
      title,
      description,
      images: [{ url: `/tour/${lang}.webp`, alt: title }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [`/tour/${lang}.webp`],
    },
    robots: {
      index: true,
      follow: true,
      googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 },
    },
    ...(googleVerification ? { verification: { google: googleVerification } } : {}),
    icons: {
      icon: { url: logoUrl(dark ? "dark" : "light"), type: "image/svg+xml" },
    },
  };
}

// Static structured data (no user input): helps search engines associate the
// brand, URL and logo. Rendered with the same nonce as the theme script.
const structuredData = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": seoUrl("/#organization"),
      name: seoSiteName,
      url: seoUrl("/"),
      logo: seoUrl(logoUrl("light")),
    },
    {
      "@type": "WebSite",
      "@id": seoUrl("/#website"),
      name: seoSiteName,
      url: seoUrl("/"),
      inLanguage: ["ar", "en"],
      publisher: { "@id": seoUrl("/#organization") },
    },
  ],
});
export default async function Layout({
  children,
  params,
}: Props & { children: React.ReactNode }) {
  const { lang } = await params;
  if (lang !== "ar" && lang !== "en") notFound();
  const theme = (await cookies()).get("bmg-theme")?.value;
  const nonce = (await headers()).get("x-theme-nonce") ?? undefined;
  return (
    <html
      lang={lang}
      dir={lang === "en" ? "ltr" : "rtl"}
      className={theme === "dark" ? "dark" : undefined}
      data-theme-preference={theme === "dark" || theme === "light" || theme === "system" ? theme : undefined}
      suppressHydrationWarning
    >
      <head>
        {[...new Set(bioImageOrigins.map((origin) => new URL(origin).origin))].map((origin) => (
          <link key={origin} rel="preconnect" href={origin} />
        ))}
        <script
          nonce={nonce}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: structuredData }}
        />
        {theme !== "dark" && theme !== "light" && (
          <script
            nonce={nonce}
            dangerouslySetInnerHTML={{ __html: restoreTheme }}
          />
        )}
      </head>
      <body>
        <FocusMode />
        {children}
      </body>
    </html>
  );
}
