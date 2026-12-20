import type { MetadataRoute } from "next";
import { helpGuides, helpPath, type HelpLang } from "../lib/help-content";
import type { Snapshot } from "../lib/hub";
import { store } from "../lib/auth/store";
import { seoLangs, seoUrl } from "../lib/seo";

export const revalidate = 3600;

const HANDLE = /^[a-z][a-z0-9_-]{2,23}$/;
const KEY = /^[a-zA-Z0-9_-]{1,48}$/;

function stamp(seconds?: number): Date | undefined {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return undefined;
  const ms = seconds > 1e12 ? seconds : seconds * 1000;
  const date = new Date(ms);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

/** Public, indexable URLs. Dynamic works/profiles are best-effort: any
 * store failure degrades to the static set instead of failing the sitemap. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const entries: MetadataRoute.Sitemap = [];

  for (const lang of seoLangs) {
    const alternates = {
      languages: Object.fromEntries(
        seoLangs.map((other) => [other, seoUrl("/" + other)]),
      ),
    };
    entries.push(
      { url: seoUrl("/" + lang), lastModified: now, changeFrequency: "daily", priority: 1, alternates },
      { url: seoUrl("/" + lang + "/privacy"), lastModified: now, changeFrequency: "yearly", priority: 0.3, alternates: { languages: Object.fromEntries(seoLangs.map((o) => [o, seoUrl("/" + o + "/privacy")])) } },
      { url: seoUrl(helpPath(lang)), lastModified: now, changeFrequency: "weekly", priority: 0.7, alternates: { languages: Object.fromEntries(seoLangs.map((o) => [o, seoUrl(helpPath(o))])) } },
    );
    for (const guide of helpGuides) {
      entries.push({
        url: seoUrl(helpPath(lang, guide.slug)),
        lastModified: now,
        changeFrequency: "monthly",
        priority: 0.6,
        alternates: {
          languages: Object.fromEntries(
            seoLangs.map((o: HelpLang) => [o, seoUrl(helpPath(o, guide.slug))]),
          ),
        },
      });
    }
  }

  try {
    const snapshot = await store<Snapshot>({
      op: "hub",
      uid: "",
      alias: "",
      action: { type: "list", item: "", person: "" },
    });
    const works = (snapshot?.works || [])
      .filter((work) => work.live && KEY.test(work.id))
      .slice(0, 400);
    for (const work of works) {
      entries.push({
        url: seoUrl("/ar/work/" + work.id),
        lastModified: stamp(work.updated) || now,
        changeFrequency: "weekly",
        priority: 0.6,
        alternates: {
          languages: Object.fromEntries(
            seoLangs.map((o) => [o, seoUrl("/" + o + "/work/" + work.id)]),
          ),
        },
      });
    }
    const people = (snapshot?.people || [])
      .filter((person) => HANDLE.test(person.handle))
      .slice(0, 400);
    for (const person of people) {
      entries.push({
        url: seoUrl("/ar/u/" + person.handle),
        lastModified: now,
        changeFrequency: "weekly",
        priority: 0.5,
        alternates: {
          languages: Object.fromEntries(
            seoLangs.map((o) => [o, seoUrl("/" + o + "/u/" + person.handle)]),
          ),
        },
      });
    }
  } catch {
    // Static entries above still produce a valid sitemap.
  }
  return entries;
}
