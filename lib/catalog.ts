import "server-only";
import type { Snapshot } from "./hub";
import { store } from "./auth/store";
import type { Result } from "./agents";

// Work search queries as a guest. Never expose private sources, drafts or saved items.
export async function publicCatalog(query: string): Promise<Result[]> {
  const data = await store<Snapshot>({
    op: "hub",
    uid: "",
    alias: "",
    action: { type: "list", item: "", person: "" },
  });
  const words = query
    .toLowerCase()
    .split(/[^\p{L}\p{N}+#]+/u)
    .filter(Boolean)
    .slice(0, 6);
  const terms: Record<string, string> = {
    مشروع: "project",
    مشاريع: "project",
    مقتطف: "snippet",
    صفحة: "web",
    مكون: "component",
    مكوّن: "component",
    جافاسكربت: "javascript",
    بايثون: "python",
    منشور: "post",
    ويب: "web",
    projects: "project",
    snippets: "snippet",
  };
  return data.works
    .filter((w) => w.live === 1 && /^[a-zA-Z0-9_-]{1,48}$/.test(w.id))
    .map((w) => {
      const hay = [w.title, w.tech, w.kind, w.summary].join(" ").toLowerCase();
      const score = words.reduce(
        (n, k) =>
          n + Number(hay.includes(k) || (!!terms[k] && hay.includes(terms[k]))),
        0,
      );
      return { w, score };
    })
    .filter(({ score }) => score || query === "*")
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map(({ w }) => ({
      title: w.title,
      path: "work/" + w.id,
      tech: w.tech,
      description: w.summary.slice(0, 180),
    }));
}


// The existing public directory returns display metadata, not account records.
// Send only the public handle and display name to the model; drop avatars,
// identifiers, and any other fields before crossing the model boundary.
export async function publicProfiles(query: string): Promise<Result[]> {
  const term = query.trim().replace(/^@/, "").toLowerCase();
  if (!term || term.length > 60 || !/^[\p{L}\p{M}\p{N} _-]+$/u.test(term))
    return [];
  const rows = await store<{ handle: string; displayName?: string | null }[]>({
    op: "directory",
    term,
  });
  const team = ["arabcode", "arab code", "عرب كود"].includes(term)
    ? [{ handle: "arabcode", displayName: "Arab Code" }]
    : [];
  return [...team, ...rows]
    .filter((p) => /^[a-z][a-z0-9_-]{2,23}$/.test(p.handle))
    .slice(0, 5)
    .map(({ handle, displayName }) => ({
      title: displayName?.slice(0, 60) || "@" + handle,
      path: "u/" + handle,
      tech: "Public profile",
      description: "@" + handle,
    }));
}

export function publicAgentLookup(query: string): Promise<Result[]> {
  const profile = /^profiles:\s*(.+)$/i.exec(query);
  return profile ? publicProfiles(profile[1]) : publicCatalog(query);
}
