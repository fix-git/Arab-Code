import { marked } from "marked";
import { Fragment, useMemo, type ReactNode } from "react";
import { bioImageOrigins } from "../../lib/bio-images";

type ElementNode = {
  nodeType: number;
  rawTagName?: string;
  rawText: string;
  childNodes: ElementNode[];
  rawAttributes: Record<string, string | undefined>;
};
// Next bundles this inert HTML parser. Use the same parser on the server
// and client, without attaching the untrusted markup to a browser document.
const {
  parse,
}: {
  parse(
    html: string,
    options: {
      lowerCaseTagName: boolean;
      blockTextElements: Record<string, boolean>;
    },
  ): ElementNode;
} = require("next/dist/compiled/node-html-parser");

function entities(value: string) {
  const names: Record<string, string> = {
    amp: "&",
    lt: "<",
    gt: ">",
    quot: '"',
    apos: "'",
    nbsp: "\u00a0",
  };
  return value.replace(
    /&(amp|lt|gt|quot|apos|nbsp|#\d{1,7}|#x[\da-fA-F]{1,6});/g,
    (raw, key: string) => {
      if (key[0] !== "#") return names[key];
      const code =
        key[1] === "x" ? parseInt(key.slice(2), 16) : Number(key.slice(1));
      return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
        ? String.fromCodePoint(code)
        : raw;
    },
  );
}

function attr(node: ElementNode, key: string) {
  const attrs = node.rawAttributes;
  const value = Object.hasOwn(attrs, key) ? attrs[key] : undefined;
  return typeof value === "string" ? entities(value) : undefined;
}

function safeURL(raw: string | undefined) {
  if (!raw) return;
  try {
    const url = new URL(raw);
    if (
      ["https:", "http:"].includes(url.protocol) &&
      !url.username &&
      !url.password
    )
      return url;
  } catch {}
}
function slug(text: string) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[\uFE0E\uFE0F]/g, "")
    .replace(/[^\p{L}\p{N}\p{M} _-]/gu, "")
    .replace(/ /g, "-");
}
function alignment(value?: string) {
  return value === "left" || value === "center" || value === "right"
    ? value
    : undefined;
}

function thumbnail(node: ElementNode, key: number) {
  const url = safeURL(attr(node, "src"));
  const alt = attr(node, "alt") || "";
  if (
    !url ||
    !bioImageOrigins.some(
      (origin) =>
        url.origin === origin ||
        (origin.endsWith("/") && url.href.startsWith(origin)),
    )
  )
    return alt;
  const width = attr(node, "width") || "";
  const height = attr(node, "height") || "";
  const size = /^(?:[1-9]\d?|100)%$/.test(width)
    ? width
    : /^[1-9]\d{0,3}$/.test(width)
      ? Number(width)
      : undefined;
  const h = !size && /^[1-9]\d{0,2}$/.test(height) ? Number(height) : undefined;
  return (
    <img
      key={key}
      src={url.href}
      alt={alt}
      title={attr(node, "title")}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      style={{ width: size, height: h }}
    />
  );
}

function renderBio(text: string) {
  const ids = new Set<string>();
  const headingId = (label: string) => {
    const base = "bio-" + slug(label);
    let id = base;
    for (let i = 1; ids.has(id); i++) id = base + "-" + i;
    ids.add(id);
    return id;
  };
  // No HTML strings or user-provided attributes are passed through to React.
  // In particular, never forward handlers, styles, srcset, IDs or arbitrary tags.
  function render(
    node: ElementNode,
    i: number,
    depth = 0,
    inLink = false,
  ): ReactNode {
    if (depth > 32) return null;
    if (node.nodeType === 3) return entities(node.rawText);
    if (node.nodeType !== 1) return null;
    const tag = node.rawTagName;
    const children = () =>
      node.childNodes.map((child, index) =>
        render(child, index, depth + 1, inLink || tag === "a"),
      );
    const align = alignment(attr(node, "align"));
    switch (tag) {
      case "img":
        return thumbnail(node, i);
      case "a": {
        const href = attr(node, "href") || "";
        const title = attr(node, "title");
        if (!inLink && href.startsWith("#")) {
          try {
            const hash = slug(decodeURIComponent(href.slice(1)));
            return (
              <a key={i} href={"#bio-" + hash} title={title}>
                {children()}
              </a>
            );
          } catch {
            return <span key={i}>{children()}</span>;
          }
        }
        const url = safeURL(href);
        if (inLink || !url) return <span key={i}>{children()}</span>;
        return (
          <a
            key={i}
            href={url.href}
            title={title}
            target="_blank"
            rel="noopener noreferrer nofollow ugc"
          >
            {children()}
          </a>
        );
      }
      case "p":
      case "div":
      case "center":
        return (
          <div
            key={i}
            className={tag === "p" ? "ac-bio-p" : "ac-bio-group"}
            dir="auto"
            style={{ textAlign: tag === "center" ? "center" : align }}
          >
            {children()}
          </div>
        );
      case "h1":
      case "h2":
      case "h3":
      case "h4":
      case "h5":
      case "h6":
        return (
          <div
            key={i}
            className="ac-bio-heading"
            dir="auto"
            style={{ textAlign: align }}
            role="heading"
            aria-level={Number(tag[1])}
            tabIndex={-1}
            id={headingId(entities(node.rawText))}
          >
            {children()}
          </div>
        );
      case "br":
        return <br key={i} />;
      case "hr":
        return <hr key={i} />;
      case "span":
      case "strong":
      case "b":
      case "i":
      case "em":
      case "del":
      case "s":
      case "u":
      case "sub":
      case "sup":
      case "kbd":
      case "mark":
      case "details":
      case "summary": {
        const Tag = tag;
        return <Tag key={i}>{children()}</Tag>;
      }
      case "pre":
        return (
          <pre key={i} dir="ltr">
            <code>{entities(node.rawText).replace(/\n$/, "")}</code>
          </pre>
        );
      case "code":
        return (
          <code key={i} dir="ltr">
            {entities(node.rawText)}
          </code>
        );
      case "blockquote":
        return (
          <blockquote dir="auto" key={i}>
            {children()}
          </blockquote>
        );
      case "ul":
        return (
          <ul key={i} dir="auto">
            {children()}
          </ul>
        );
      case "ol": {
        const start = attr(node, "start") || "";
        return (
          <ol
            key={i}
            dir="auto"
            start={/^\d{1,9}$/.test(start) ? Number(start) : undefined}
          >
            {children()}
          </ol>
        );
      }
      case "li":
        return (
          <li
            key={i}
            className={
              node.childNodes.some((c) => c.rawTagName === "input")
                ? "ac-bio-task"
                : undefined
            }
          >
            {children()}
          </li>
        );
      case "input":
        return attr(node, "type") === "checkbox" ? (
          <input
            key={i}
            type="checkbox"
            checked={attr(node, "checked") !== undefined}
            disabled
            readOnly
          />
        ) : null;
      case "table": {
        const sections = node.childNodes.filter((n) =>
          ["thead", "tbody", "tfoot"].includes(n.rawTagName || ""),
        );
        const rows = node.childNodes.filter((n) => n.rawTagName === "tr");
        const headings =
          sections
            .find((s) => s.rawTagName === "thead")
            ?.childNodes.find((n) => n.rawTagName === "tr")
            ?.childNodes.filter((c) => c.rawTagName === "th") ?? [];
        const wide =
          headings.length >= 3 && headings.every((h) => h.rawText.trim());
        const renderRows = (nodes: ElementNode[]) =>
          nodes
            .filter((n) => n.rawTagName === "tr")
            .map((row, r) => (
              <tr key={r}>
                {row.childNodes
                  .filter((n) => n.rawTagName === "th" || n.rawTagName === "td")
                  .map((cell, c) => {
                    const Cell = cell.rawTagName;
                    if (Cell !== "td" && Cell !== "th") return null;
                    return (
                      <Cell
                        key={c}
                        dir="auto"
                        data-label={
                          wide && Cell === "td" && headings[c]
                            ? entities(headings[c].rawText)
                            : undefined
                        }
                        scope={Cell === "th" ? "col" : undefined}
                        style={{
                          textAlign: alignment(attr(cell, "align")),
                        }}
                      >
                        {cell.childNodes.map((child, index) =>
                          render(child, index, depth + 1, inLink),
                        )}
                      </Cell>
                    );
                  })}
              </tr>
            ));
        return (
          <div
            key={i}
            className="ac-bio-table"
            data-wide={wide || undefined}
            dir="auto"
          >
            <table>
              {sections.map((s, k) => {
                const Section =
                  s.rawTagName === "thead"
                    ? "thead"
                    : s.rawTagName === "tfoot"
                      ? "tfoot"
                      : "tbody";
                return <Section key={k}>{renderRows(s.childNodes)}</Section>;
              })}
              {rows.length > 0 && <tbody>{renderRows(rows)}</tbody>}
            </table>
          </div>
        );
      }
      case "script":
      case "style":
      case "iframe":
      case "object":
      case "embed":
      case "svg":
      case "math":
      case "textarea":
      case "template":
      case "form":
        return null;
      default:
        return <Fragment key={i}>{children()}</Fragment>;
    }
  }
  try {
    const html = marked.parse(text, { gfm: true, async: false });
    // Some mobile keyboards substitute smart quotes inside README tags.
    const normalized = html.replace(
      /<(?:p|div|img|a|h[1-6])\s[^<>]*>/gi,
      (tag) => tag.replace(/[“”]/g, '"').replace(/[‘’]/g, "'"),
    );
    return parse(normalized, {
      lowerCaseTagName: true,
      blockTextElements: { script: true, style: true },
    }).childNodes.map((n, i) => render(n, i));
  } catch {
    return <div className="ac-bio-plain">{text}</div>;
  }
}

export default function BioContent({ text }: { text: string }) {
  const body = useMemo(() => renderBio(text), [text]);
  return (
    <div className="ac-bio" dir="auto">
      {body}
    </div>
  );
}
