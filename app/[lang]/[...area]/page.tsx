import { StatusPage } from "../../StatusPage";
import { failureStatus } from "../../../lib/error-status";
import { key as oauthKey, oauthEnabled } from "../../../lib/auth/oauth-provider";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { notFound, redirect } from "next/navigation";
import { cache, Suspense } from "react";
import { currentUser, sessionDigest } from "../../../lib/auth/session";
import { currentAdmin, type AdminRole } from "../../../lib/auth/admin";
import LoadingMark from "../../LoadingMark";
import { AdminPageLoading } from "../../hub/AdminLoading";

import { keyPattern, readPortal } from "../../../lib/portal";
import { breadcrumbLd, ldJson, profileLd, seoDescription, seoMetadata, workLd, type SeoLang } from "../../../lib/seo";
import { kinds } from "../../../lib/hub";
import Portal from "../../hub/Portal";
import { pages } from "../../hub/pages";
// Share the snapshot between metadata and rendering within this request only.
const loadPortal = cache(readPortal);
export const viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
} as const;
type Props = { params: Promise<{ lang: string; area: string[] }> };
export async function generateMetadata({ params }: Props) {
  const { lang, area } = await params;
  const seoLang: SeoLang = lang === "en" ? "en" : "ar";
  const en = seoLang === "en";
  const [slug, id = ""] = area;
  if (slug === "settings" && area[1] === "oauth-apps") return {
    title: en ? "OAuth Apps" : "تطبيقات OAuth", robots: { index: false, follow: false },
  };
  // Public guest pages (a published work / a profile) are indexable with
  // real titles and descriptions; everything session-gated stays noindex.
  if ((slug === "work" || slug === "u") && id) {
    try {
      const snapshot = await loadPortal(
        slug === "work" ? id : "",
        slug === "u" ? id.toLowerCase() : "",
        true,
      );
      if (slug === "work") {
        const work = snapshot?.data.works.find((entry) => entry.id === id);
        if (work?.live) return seoMetadata({
          lang: seoLang,
          title: `${work.title} | Arab Code`,
          description: seoDescription(work.summary, en
            ? `Explore “${work.title}” by @${work.handle} and join the discussion on Arab Code.`
            : `استكشف «${work.title}» من أعمال @${work.handle} وشارك في النقاش على عرب كود.`),
          path: `/${lang}/work/${id}`,
          pathFor: (other) => `/${other}/work/${id}`,
          type: "article",
        });
      } else {
        const person = snapshot?.data.people.find(
          (entry) => entry.handle === id.toLowerCase(),
        );
        if (person) return seoMetadata({
          lang: seoLang,
          title: `${person.displayName || person.handle} (@${person.handle}) | Arab Code`,
          description: seoDescription(person.bio, en
            ? `Browse public projects and code shared by @${person.handle} on Arab Code.`
            : `تصفّح المشاريع والأكواد التي نشرها @${person.handle} على عرب كود.`),
          path: `/${lang}/u/${person.handle}`,
          pathFor: (other) => `/${other}/u/${person.handle}`,
          image: person.avatar || undefined,
          type: "profile",
        });
      }
    } catch {
      // Fall through to the noindex default below.
    }
    return { robots: { index: false, follow: false } };
  }
  const title = pages.find(([pageSlug]) => pageSlug === slug);
  return {
    title: title?.[en ? 2 : 1] || "Arab Code",
    robots: { index: false, follow: false },
  };
}
export default async function Page({ params }: Props) {
  const { lang, area } = await params;
  const [slug, id = ""] = area;
  const oauthArea=slug==="settings" && id==="oauth-apps" && area.length<=3 && (!area[2] || area[2]==="new" || oauthKey.test(area[2]));
  if(oauthArea && !oauthEnabled())notFound();
  if (
    !oauthArea && (!pages.some(([s]) => s === slug) ||
    area.length > 2 ||
    (id && !keyPattern.test(id)) ||
    (slug === "work" && !id) ||
    (id && !["work", "studio", "u"].includes(slug)))
  )
    notFound();
  const allowGuest = !!id && (slug === "work" || slug === "u");
  const hasSession = !!(await sessionDigest());
  if (!allowGuest && !hasSession) redirect("/" + lang + "/login");
  const read = () => loadPortal(
    slug === "work" || slug === "studio" ? id : "",
    slug === "u" ? id.toLowerCase() : "",
    allowGuest,
  ).catch((error: unknown) => ({ failure: failureStatus(error, 503) }));
  const snapshot = slug === "admin" ? undefined : read();
  const access = hasSession ? currentAdmin() : Promise.resolve(null);
  if (allowGuest) {
    const adminRole = (await access)?.role;
    return <Content {...{ lang, area, slug, id, pending: snapshot!, adminRole }} />;
  }

  // Resolve authentication before streaming so expired sessions still get a
  // normal HTTP redirect. Do not load the admin shell for non-administrators.
  const [user, admin] = await Promise.all([currentUser().catch(() => undefined), access]);
  if (user === null) redirect("/" + lang + "/login");
  if (slug === "admin" && !admin) notFound();
  const adminRole = admin?.role;
  const pending = snapshot ?? read();
  return (
    <Suspense fallback={slug === "admin" ? <AdminPageLoading en={lang === "en"} /> : <LoadingMark en={lang === "en"} pending />}>
      <Content {...{ lang, area, slug, id, pending, adminRole }} />
    </Suspense>
  );
}

async function Content({ lang, area, slug, id, pending, adminRole }: {
  lang: string;
  area: string[];
  slug: string;
  id: string;
  adminRole?: AdminRole;
  pending: Promise<Awaited<ReturnType<typeof readPortal>> | { failure: number }>;
}) {
  const en = lang === "en";
  const result = await pending;
  if (result === null) redirect("/" + lang + "/login");
  if ("failure" in result)
    return <StatusPage lang={en ? "en" : "ar"} status={result.failure} />;
  const { data, user } = result;
  if (slug === "work" && !data.works.some((x) => x.id === id)) notFound();
  if (
    slug === "studio" &&
    id &&
    !kinds.some((k) => k === id) &&
    !data.works.some((x) => x.id === id && x.mine)
  )
    notFound();
  if (
    slug === "u" &&
    id &&
    id !== "arabcode" &&
    !data.people.some((p) => p.handle === id.toLowerCase())
  )
    notFound();
  const demos = ["dunes", "orbit", "timer", "palette"];
  const sources = ["Dunes.tsx", "Orbit.html", "Timer.tsx", "Palette.tsx"].map(
    (file, i) => {
      const needs =
        slug === "work"
          ? id === demos[i]
          : i === 1 &&
            [
              "home",
              "explore",
              "community",
              "marketplace",
              "saved",
              "u",
            ].includes(slug);
      return needs
        ? readFileSync(join(process.cwd(), "app", "examples", file), "utf8")
        : "";
    },
  );
  const seoLang: SeoLang = en ? "en" : "ar";
  const work = slug === "work" ? data.works.find((entry) => entry.id === id && entry.live) : undefined;
  const person = slug === "u" ? data.people.find((entry) => entry.handle === id.toLowerCase()) : undefined;
  const structuredData = work
    ? {
        "@context": "https://schema.org",
        "@graph": [
          workLd({ lang: seoLang, kind: work.kind, id: work.id, title: work.title, summary: work.summary, tech: work.tech, handle: work.handle, updated: work.updated }),
          breadcrumbLd([
            { name: en ? "Home" : "الرئيسية", path: "/" + lang },
            { name: work.title, path: `/${lang}/work/${work.id}` },
          ]),
        ],
      }
    : person
      ? {
          "@context": "https://schema.org",
          "@graph": [
            profileLd({ lang: seoLang, handle: person.handle, displayName: person.displayName, bio: person.bio, image: person.avatar }),
            breadcrumbLd([
              { name: en ? "Home" : "الرئيسية", path: "/" + lang },
              { name: person.displayName || person.handle, path: `/${lang}/u/${person.handle}` },
            ]),
          ],
        }
      : null;
  return (
    <>
    {structuredData && (
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(structuredData) }} />
    )}
    <Portal
      key={area.join("/")}
      {...{ data, sources, slug, id, adminRole }}
      oauthPage={slug==="settings" && id==="oauth-apps" ? (area[2] || "list") : undefined}
      name={user?.name || ""}
      account={
        slug === "settings" && user
          ? {
              email: user.email,
              provider: user.provider,
              verified: user.verified,
              oauthApps: oauthEnabled(),
            }
          : undefined
      }
    />
    </>
  );
}
