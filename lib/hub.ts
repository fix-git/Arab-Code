import type { ProfileLinks } from "./profile-links";
export const kinds = [
  "project",
  "web",
  "snippet",
  "component",
  "post",
  "product",
] as const;
export const demos = ["dunes", "orbit", "timer", "palette"];
export type Kind = (typeof kinds)[number];
export type FileItem = { name: string; code: string };
export type DocumentData = {
  kind: Kind;
  title: string;
  summary: string;
  tech: string;
  price: number;
  files: FileItem[];
};
export type Verification = "none" | "standard" | "pro";
export type Work = Omit<DocumentData, "files"> & Identity & {
  publishedAt?: number|null; feedTime?: number; views?: number; reposts?: number; reposted?: number; via?: string; repostTime?: number;
  id: string;
  live: number;
  pinned: number;
  updated: number;
  likes: number;
  saves: number;
  replies: number;
  liked: number;
  saved: number;
  mine: number;
};
export type Identity = {
  handle: string;
  displayName?: string;
  avatar?: string | null;
  verification?: Verification;
};
export type PublicProfile = Identity & {
  bio: string;
  cover?: string | null;
  links?: ProfileLinks;
};
export type Creator = PublicProfile & {
  followers: number;
  following: number;
  followingCount: number;
};
export type Activity = {
  id: string;
  handle: string;
  kind: string;
  message: string;
  stamp: number;
  target: string;
  title: string;
};
export type CommentRow = Identity & {
  parent?: string;
  id: string;
  message: string;
  stamp: number;
  replies: number;
  hearts: number;
  liked: number;
};
export type CommentPage = { rows: CommentRow[]; more: boolean; total: number };
export type Snapshot = {
  me: PublicProfile & { seen: number; followers: number; followingCount: number };
  works: Work[];
  people: Creator[];
  team?: Creator;
  events: Activity[];
  comments: Activity[];
  source?: string;
};
export type T = (ar: string, en: string) => string;
export const types = (t: T) => ({
  project: t("مشروع", "Project"),
  web: t("صفحة ويب", "Web page"),
  snippet: t("مقتطف", "Snippet"),
  component: t("مكوّن", "Component"),
  post: t("منشور", "Post"),
  product: t("منتج", "Product"),
});
export const maxBioLength = 8000;
export const maxBytes = 96000;
