import { kinds, type Kind, type Work } from "./hub.ts";

export const explorePageSize = 12;
export const exploreKinds = ["all", ...kinds] as const;
export const exploreSorts = ["new", "top"] as const;
export type ExploreKind = "all" | Kind;
export type ExploreSort = typeof exploreSorts[number];
export type ExploreCursor = { score: number; updated: number; id: string };
export type ExploreCriteria = { q: string; kind: ExploreKind; sort: ExploreSort; after: string };
export type ExplorePage = { items: Work[]; next: string | null };

export function parseExploreCursor(value: string): ExploreCursor | null {
  const match = /^(\d{1,16})\.(\d{1,16})\.([a-zA-Z0-9_-]{1,48})$/.exec(value);
  if (!match) return null;
  const score = Number(match[1]);
  const updated = Number(match[2]);
  return Number.isSafeInteger(score) && Number.isSafeInteger(updated) ? { score, updated, id: match[3] } : null;
}

export function exploreCriteria(q: unknown, kind: unknown, sort: unknown, after: unknown): ExploreCriteria | null {
  if (typeof q !== "string" || q.length > 80 || /\p{Cc}/u.test(q) ||
      !exploreKinds.includes(kind as ExploreKind) || !exploreSorts.includes(sort as ExploreSort) ||
      typeof after !== "string") return null;
  const cursor = after ? parseExploreCursor(after) : null;
  if (after && (!cursor || (sort === "new" && cursor.score !== 0))) return null;
  return { q: q.trim().replace(/^@/, "").toLowerCase(), kind: kind as ExploreKind, sort: sort as ExploreSort, after };
}
