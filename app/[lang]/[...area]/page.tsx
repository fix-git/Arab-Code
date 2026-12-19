import { key as oauthKey, oauthEnabled } from "../../../lib/auth/oauth-provider";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { currentUser, sessionDigest } from "../../../lib/auth/session";
import { currentAdmin, type AdminRole } from "../../../lib/auth/admin";
import LoadingMark from "../../LoadingMark";
import { AdminPageLoading } from "../../hub/AdminLoading";

import { keyPattern, readPortal } from "../../../lib/portal";
import { kinds } from "../../../lib/hub";
import Portal from "../../hub/Portal";
import { pages } from "../../hub/pages";
export const viewport = {
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
} as const;
type Props = { params: Promise<{ lang: string; area: string[] }> };
export async function generateMetadata({ params }: Props) {
  const { lang, area } = await params;
  const title = pages.find(([slug]) => slug === area[0]);
  if(area[0]==="settings" && area[1]==="oauth-apps")return {
    title:(lang==="ar"?"تطبيقات OAuth":"OAuth Apps")+" | Arab code", robots:{index:false,follow:false}
  };
  return {
    title: (title?.[lang === "ar" ? 1 : 2] || "Arab code") + " | Arab code",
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
  const read = () => readPortal(
    slug === "work" || slug === "studio" ? id : "",
    slug === "u" ? id.toLowerCase() : "",
    allowGuest,
  ).catch(() => undefined);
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
  pending: Promise<Awaited<ReturnType<typeof readPortal>> | undefined>;
}) {
  const en = lang === "en";
  const result = await pending;
  if (result === null) redirect("/" + lang + "/login");
  if (!result)
    return (
      <main style={{ maxWidth: 550, margin: "18vh auto", padding: 24 }}>
        <h1>Arab code</h1>
        <p>
          {en
            ? "Cannot load your space right now."
            : "تعذّر تحميل مساحتك حاليًا."}
        </p>
        <a href={"/" + lang + "/" + area.join("/")}>
          {en ? "Try again" : "حاول مجددًا"}
        </a>{" "}
        · <a href={"/" + lang + "/account"}>{en ? "Account" : "حسابي"}</a>
      </main>
    );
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
  return (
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
  );
}
