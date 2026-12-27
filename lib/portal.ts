import "server-only";
import { normalizeLinks } from "./profile-links";
import { isAgentHandle } from "./agent-identity";
import { index, open, seal } from "./auth/crypto";
import { sessionDigest, decodeUser, type Row } from "./auth/session";
import { store } from "./auth/store";
import {
  kinds,
  maxBytes,
  maxBioLength,
  type Snapshot,
  type CommentPage,
  type FileItem,
} from "./hub";
import type { Command } from "../db/worker";
import { randomUUID } from "node:crypto";
type Action = Extract<Command, { op: "hub" }>["action"];
export const keyPattern = /^[a-zA-Z0-9_-]{1,48}$/;
const handlePattern = /^[a-z][a-z0-9_-]{2,23}$/;
function execute<R>(uid: string, action: Action) {
  return store<R>({
    op: "hub",
    alias: "dev-" + index("alias", uid).slice(0, 12).toLowerCase(),
    uid,
    action,
  });
}
export async function readPortal(
  item: string,
  person: string,
  allowGuest: boolean,
) {
  const hash = await sessionDigest();
  const view = hash
    ? await store<{ user: Row; data: Snapshot | null } | null>({
        op: "view",
        hash,
        item,
        person,
      })
    : null;
  const user = decodeUser(view?.user ?? null);
  if (!user && !allowGuest) return null;
  const uid = user?.id || "";
  const data =
    view?.data ??
    (await execute<Snapshot>(uid, { type: "list", item, person }));

  if (!data.me) throw Error("Missing profile");
  // Replies are loaded independently when opening a discussion.
  data.comments = [];
  // Only the profile being viewed needs a full Markdown biography.
  for (const entry of data.people)
    if (entry.handle !== (person || data.me.handle)) entry.bio = "";
  if (data.team) data.people.push(data.team);
  if (data.source?.startsWith("v1:"))
    data.source = JSON.stringify(
      open<FileItem[]>("files:" + uid + ":" + item, data.source.slice(3)),
    );
  return { data, user };
}
function str(raw: unknown, max: number) {
  if (typeof raw !== "string" || raw.length > max || raw.includes("\0"))
    throw new RangeError();
  return raw.trim();
}
export async function listComments(params: URLSearchParams) {
  const item = params.get("item") || "",
    parent = params.get("parent") || "",
    after = params.get("after") || "",
    focus = params.get("focus") || "";
  if (
    !keyPattern.test(item) ||
    [parent, after, focus].some((key) => key && !keyPattern.test(key))
  )
    throw new RangeError();
  return store<CommentPage | null>({
    op: "comments",
    ...(focus && {focus}),
    tree: params.get("tree") === "1",
    hash: (await sessionDigest()) || "",
    item,
    parent,
    after,
  });
}
export function mutate(uid: string, input: Record<string, unknown>) {
  const type = input.type;
  const item = str(input.item ?? "", 48);
  if (item && !keyPattern.test(item)) throw new RangeError();
  const on = input.on === true;
  if (type === "read") return execute(uid, { type });
  if (type === "profile" || type === "follow") {
    const handle = str(input.handle, 24).toLowerCase();
    if (
      !handlePattern.test(handle) ||
      (type === "profile" && (handle === "arabcode" || isAgentHandle(handle))) ||
      ["admin", "support", "moderator", "bmg"].includes(handle)
    )
      throw new RangeError();
    if (
      type === "profile" &&
      handle.startsWith("dev-") &&
      handle !== "dev-" + index("alias", uid).slice(0, 12).toLowerCase()
    )
      throw new RangeError();
    const displayName =
      type === "profile" && input.displayName !== undefined
        ? str(input.displayName, 60)
        : undefined;
    if (
      displayName &&
      /[\x00-\x1F\x7f\u202a-\u202e\u2066-\u2069]/.test(displayName)
    )
      throw new RangeError();
    return execute(
      uid,
      type === "profile"
        ? {
            type,
            handle,
            displayName,
            bio: str(input.bio, maxBioLength),
            links:
              input.links === undefined
                ? undefined
                : JSON.stringify(normalizeLinks(input.links)),
          }
        : { type, handle, on },
    );
  }
  if (type === "heart") {
    const key = str(input.key, 48);
    if (!item || !keyPattern.test(key) || typeof input.on !== "boolean")
      throw new RangeError();
    return execute(uid, { type, item, key, on });
  }
  if (type === "removeComment") {
    const key = str(input.key, 48),
      expectedReplies = input.expectedReplies;
    if (!keyPattern.test(key)) throw new RangeError();
    if (expectedReplies === undefined) return execute(uid, { type, key });
    if (
      !item ||
      typeof expectedReplies !== "number" ||
      !Number.isSafeInteger(expectedReplies) ||
      expectedReplies < 0 ||
      expectedReplies >= Number.MAX_SAFE_INTEGER
    )
      throw new RangeError();
    return execute(uid, { type, key, item, expectedReplies });
  }
  if (type === "write") {
    const { kind, files, revision } = input;
    if (
      !kinds.some((k) => k === kind) ||
      typeof kind !== "string" ||
      !Number.isSafeInteger(revision) ||
      typeof revision !== "number" ||
      revision < 0 ||
      !!revision !== !!item
    )
      throw new RangeError();
    const title = str(input.title, 86),
      summary = str(input.summary, 1600),
      tech = str(input.tech, 36);
    const price = kind === "product" ? Number(input.price) : 0;
    if (
      !Number.isSafeInteger(price) ||
      price < 0 ||
      price > 99999 ||
      !Array.isArray(files) ||
      files.length > 30
    )
      throw new RangeError();
    const live = input.live === true ? 1 : 0;
    const names = new Set<string>();
    const clean = files.map((f) => {
      const name = str(f?.name, 90);
      if (
        !name ||
        name.includes("..") ||
        /[\\:\x00-\x1f]/.test(name) ||
        name.startsWith("/") ||
        names.has(name) ||
        typeof f.code !== "string" ||
        f.code.includes("\0")
      )
        throw new RangeError();
      names.add(name);
      return { name, code: f.code };
    });
    if (
      !title ||
      !clean.length ||
      Buffer.byteLength(JSON.stringify(clean)) > maxBytes ||
      (live &&
        (kind === "post" || kind === "product"
          ? !summary || (kind === "product" && !price)
          : !clean.some((f) => f.code.trim())))
    )
      throw new RangeError();
    const id = item || randomUUID();
    const source =
      !live || price
        ? "v1:" + seal("files:" + uid + ":" + id, clean)
        : JSON.stringify(
            kind === "post" ? [{ name: "post.txt", code: "" }] : clean,
          );
    return execute(uid, {
      type,
      item: id,
      revision,
      title,
      summary,
      kind,
      tech,
      price,
      source,
      live,
    });
  }
  if (!item) throw new RangeError();
  if (type === "delete") return execute(uid, { type, item });
  if (type === "pin") {
    if (typeof input.on !== "boolean") throw new RangeError();
    return execute(uid, { type, item, on });
  }
  if (type === "mark") {
    const { kind } = input;
    if (kind === "like" || kind === "save" || kind === "comment") {
      const parent = kind === "comment" ? str(input.parent ?? "", 48) : "";
      if (parent && !keyPattern.test(parent)) throw new RangeError();
      const message = kind === "comment" ? str(input.message, 800) : "";
      if (kind === "comment" && (!message || !on)) throw new RangeError();
      return store<{ limited?: boolean; id?: string; stamp?: number } | null>({
        op: "limitedMark",
        uid,
        bucket: index(
          "limit",
          (kind === "comment" ? "publish" : "workspace") + ":user:" + uid,
        ),
        action: {
          type,
          kind,
          on,
          message,
          parent,
          item,
          key:
            kind === "comment"
              ? randomUUID()
              : index("event", uid + ":" + kind + ":" + item),
        },
      });
    }
  }
  throw new RangeError();
}
