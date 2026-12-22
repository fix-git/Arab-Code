import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Metadata } from "next";
import { seoDescriptions, seoMetadata, seoSiteName, type SeoLang } from "../../lib/seo";
import Home from "../Home";
import { cookies } from "next/headers";
import { currentUser, sessionName } from "../../lib/auth/session";
import { Suspense } from "react";
import LoadingMark from "../LoadingMark";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const lang: SeoLang = (await params).lang === "en" ? "en" : "ar";
  return seoMetadata({
    lang,
    title: lang === "en" ? `${seoSiteName} | Share Code and Publish Web Projects` : `عرب كود | شارك الأكواد وانشر مشاريع الويب | ${seoSiteName}`,
    description: seoDescriptions[lang],
    path: "/" + lang,
    pathFor: (other) => "/" + other,
  });
}

export default async function Page({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  // Keep the public page and privacy link visible without hydration.
  if (!(await cookies()).has(sessionName)) return <Content />;
  return (
    <Suspense fallback={<LoadingMark en={lang === "en"} pending />}>
      <Content />
    </Suspense>
  );
}
async function Content() {
  const sources = ["Dunes.tsx", "Orbit.html", "Timer.tsx", "Palette.tsx"].map(
    (file) =>
      readFileSync(join(process.cwd(), "app", "examples", file), "utf8"),
  );
  const user = await currentUser().catch(() => null);
  return <Home sources={sources} signedIn={!!user} />;
}
