import type { MetadataRoute } from "next";
import { helpGuides, helpPath, type HelpLang } from "../lib/help-content";
import type { Snapshot } from "../lib/hub";
import { store } from "../lib/auth/store";
import { seoAlternates, seoLangs } from "../lib/seo";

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
  const entries = new Map<string, MetadataRoute.Sitemap[number]>();
  function add(path: (lang: HelpLang) => string, lastModified?: Date) {
    for (const lang of seoLangs) {
      const { canonical: url, languages } = seoAlternates(lang, path);
      entries.set(url, { url, alternates: { languages }, ...(lastModified ? { lastModified } : {}) });
    }
  }
  add(lang => "/" + lang);
  add(lang => "/" + lang + "/privacy");
  add(lang => helpPath(lang));
  for (const guide of helpGuides) add(lang => helpPath(lang, guide.slug));

  // Prefer the dedicated sitemap feed (the hub snapshot caps works/people
  // at 100). Falls back to the snapshot while an older worker is deployed,
  // and to the static set during store outages.
  let indexed = false;
  try {
    const data = await store<{
      works?: Array<{ id: string; updated?: number }>;
      people?: Array<{ handle: string }>;
    } | null>({ op: "sitemapIndex" });
    if (Array.isArray(data?.works) && Array.isArray(data?.people)) {
      indexed = true;
      for (const work of data.works) {
        if (KEY.test(work.id))
          add(lang => "/" + lang + "/work/" + work.id, stamp(work.updated));
      }
      for (const person of data.people) {
        if (HANDLE.test(person.handle)) add(lang => "/" + lang + "/u/" + person.handle);
      }
    }
  } catch {}
  if (!indexed) {
    try {
      const snapshot = await store<Snapshot>({
        op: "hub",
        uid: "",
        alias: "",
        action: { type: "list", item: "", person: "" },
      });
      for (const work of snapshot.works) {
        if (work.live && KEY.test(work.id))
          add(lang => "/" + lang + "/work/" + work.id, stamp(work.updated));
      }
      const profiles = snapshot.team ? [...snapshot.people, snapshot.team] : snapshot.people;
      for (const person of profiles) {
        if (HANDLE.test(person.handle)) add(lang => "/" + lang + "/u/" + person.handle);
      }
    } catch {
      // Keep public static pages discoverable during store outages.
    }
  }
  return [...entries.values()];
}
