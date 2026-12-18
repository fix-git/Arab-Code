import { readFileSync } from "node:fs";
import { join } from "node:path";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { currentUser, sessionDigest } from "../../../lib/auth/session";
import LoadingMark from "../../LoadingMark";

import { keyPattern, readPortal } from "../../../lib/portal";
import { isSeedAdminHandle } from "../../../lib/admin-identity";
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
  return {
    title: (title?.[lang === "ar" ? 1 : 2] || "Arab code") + " | Arab code",
    robots: { index: false, follow: false },
  };
}
export default async function Page({ params }: Props) {
  const { lang, area } = await params;
  const [slug, id = ""] = area;
  if (
    !pages.some(([s]) => s === slug) ||
    area.length > 2 ||
    (id && !keyPattern.test(id)) ||
    (slug === "work" && !id) ||
    (id && !["work", "studio", "u"].includes(slug))
  )
    notFound();
  const allowGuest = !!id && (slug === "work" || slug === "u");
  if (!allowGuest && !(await sessionDigest())) redirect("/" + lang + "/login");
  const pending = readPortal(
    slug === "work" || slug === "studio" ? id : "",
    slug === "u" ? id.toLowerCase() : "",
    allowGuest,
  ).catch(() => undefined);
  if (allowGuest) return <Content {...{ lang, area, slug, id, pending }} />;

  // Resolve authentication before streaming so expired sessions still get a
  // normal HTTP redirect. Load the heavier workspace snapshot in parallel.
  const user = await currentUser().catch(() => undefined);
  if (user === null) redirect("/" + lang + "/login");
  // Resolve the admin gate before streaming starts so non-admins receive a
  // real 404 status instead of a 200 shell with a not-found body. The
  // snapshot is awaited only for this low-traffic route.
  if (slug === "admin") {
    const result = await pending;
    const me = result?.data.me;
    if (!me || !(me.role === "admin" || isSeedAdminHandle(me.handle || "")))
      notFound();
  }
  return (
    <Suspense fallback={<LoadingMark en={lang === "en"} pending />}>
      <Content {...{ lang, area, slug, id, pending }} />
    </Suspense>
  );
}

async function Content({ lang, area, slug, id, pending }: {
  lang: string;
  area: string[];
  slug: string;
  id: string;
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
  // The admin console is invisible to everyone else: no nav entry, and this
  // route answers 404 (not a redirect that reveals it exists) for non-admins.
  if (
    slug === "admin" &&
    !(data.me.role === "admin" || isSeedAdminHandle(data.me.handle || ""))
  )
    notFound();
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
      {...{ data, sources, slug, id }}
      name={user?.name || ""}
      account={
        slug === "settings" && user
          ? {
              email: user.email,
              provider: user.provider,
              verified: user.verified,
            }
          : undefined
      }
    />
  );
}
