import { parse, serializeOuter, type DefaultTreeAdapterMap } from "parse5";
import type { FileItem, Work } from "./hub";

type Node = DefaultTreeAdapterMap["childNode"];
type Element = DefaultTreeAdapterMap["element"];
const tags = new Set(("html head body main section article header footer nav aside div span p h1 h2 h3 h4 h5 h6 ul ol li dl dt dd table caption thead tbody tfoot tr th td col colgroup figure figcaption a button input label textarea select option img picture strong em b i u s small code pre blockquote br hr time mark sub sup details summary progress meter style svg g path circle rect ellipse line polyline polygon title").split(" "));
const attrs = new Set(("id class style dir lang title alt type value placeholder width height start checked selected open rows cols colspan rowspan viewbox d fill stroke stroke-width stroke-linecap stroke-linejoin cx cy r rx ry x y x1 x2 y1 y2 points transform").split(" "));
const inlineImage = /^data:image\/(?:png|jpeg|gif|webp|avif);base64,[a-z0-9+/=]+$/i;
const hasTag = (node: Node): node is Element => "tagName" in node;
export function canShowThumbnail(work: Pick<Work, "kind" | "live" | "price">) {
  return work.live === 1 && work.price === 0 &&
    work.kind !== "post" && work.kind !== "product";
}

export function projectThumbnail(source: unknown): string | null {
  if (typeof source !== "string" || !source.startsWith("[") || source.length > 100_000)
    return null;
  const parsed: unknown = JSON.parse(source);
  if (!Array.isArray(parsed)) return null;
  const files = parsed.filter((f): f is FileItem =>
    !!f && typeof f.name === "string" && typeof f.code === "string",
  );
  const html = files.find((f) => /(?:^|\/)index\.html?$/i.test(f.name))
    ?? files.find((f) => /\.html?$/i.test(f.name));
  if (!html?.code.trim()) return null;
  const doc = parse(html.code);
  let budget = 1500;
  function clean(node: Node, depth: number): boolean {
    if (--budget < 0 || depth > 45) return false;
    if (!hasTag(node)) return node.nodeName === "#text";
    // Preserve form layout, but not form behavior or destinations.
    if (node.tagName === "form") node.nodeName = node.tagName = "div";
    if (!tags.has(node.tagName)) return false;
    node.attrs = node.attrs.filter(({ name, namespace, value }) =>
      !namespace && (attrs.has(name.toLowerCase()) ||
        (name === "src" && node.tagName === "img" && inlineImage.test(value))),
    );
    if (["button", "input", "textarea", "select"].includes(node.tagName)) {
      node.attrs.push({ name: "disabled", value: "" });
    }
    node.childNodes = node.childNodes.filter((child) => clean(child, depth + 1));
    return true;
  }
  const root = doc.childNodes.find(hasTag);
  if (!root || !clean(root, 0)) return null;
  const head = root.childNodes.find(
    (n): n is Element => hasTag(n) && n.tagName === "head",
  );
  if (!head) return null;
  const body = root.childNodes.find((n): n is Element => hasTag(n) && n.tagName === "body");
  function hasContent(node: Node): boolean {
    if (!hasTag(node)) return node.nodeName === "#text" && !!node.value.trim();
    if (node.tagName === "style" || node.tagName === "title") return false;
    return ["svg", "input", "hr", "progress", "meter"].includes(node.tagName) ||
      node.attrs.some(a => a.name === "src" || a.name === "style" || a.name === "class") ||
      node.childNodes.some(hasContent);
  }
  if (!body?.childNodes.some(hasContent)) return null;
  const css = files.filter((f) => /\.css$/i.test(f.name)).map((f) => f.code).join("\n");
  const extras = parse(
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<style>html{overflow:hidden;background:#fff;color:#171717}' +
    css.replace(/<\/style/gi, "<\\/style") + '</style>',
  ).childNodes.find(hasTag)?.childNodes.find(
    (n): n is Element => hasTag(n) && n.tagName === "head",
  );
  if (extras) head.childNodes.unshift(...extras.childNodes);
  return "<!doctype html>" + serializeOuter(root);
}
