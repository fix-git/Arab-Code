import { parseFragment, type DefaultTreeAdapterMap } from "parse5";
import { bioMarkdown } from "./bio-markdown";
import { Fragment, useEffect, useMemo, useRef, type ReactNode } from "react";
import { bioImageSource } from "../../lib/bio-images";

type RawNode = DefaultTreeAdapterMap["childNode"];
type ElementNode = DefaultTreeAdapterMap["element"];

const element = (node: RawNode): node is ElementNode =>
  "tagName" in node && node.namespaceURI === "http://www.w3.org/1999/xhtml";

function content(node: RawNode): string {
  if ("value" in node && node.nodeName === "#text") return node.value;
  return element(node) ? node.childNodes.map(content).join("") : "";
}

function attr(node: ElementNode, key: string) {
  return node.attrs.find(({ name, namespace }) => name === key && !namespace)?.value;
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
    .normalize("NFC")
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

function widthValue(width = "") {
  return /^(?:[1-9]\d?|100)%$/.test(width)
    ? width
    : /^[1-9]\d{0,3}$/.test(width)
      ? Number(width)
      : undefined;
}

function thumbnail(node: ElementNode, key: number) {
  const src = bioImageSource(attr(node, "src"));
  const alt = attr(node, "alt") || "";
  if (!src) return alt;
  return (
    <img
      key={key}
      src={src}
      alt={alt}
      title={attr(node, "title")}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      style={{ width: widthValue(attr(node, "width")) }}
    />
  );
}

function renderBio(text: string, importantLabel: string, prefix: string) {
  const ids = new Set<string>();
  const headingId = (label: string) => {
    const base = prefix + slug(label);
    let id = base;
    for (let i = 1; ids.has(id); i++) id = base + "-" + i;
    ids.add(id);
    return id;
  };
  // No HTML strings or user-provided attributes are passed through to React.
  // In particular, never forward handlers, styles, srcset, IDs or arbitrary tags.
  function render(
    node: RawNode,
    i: number,
    depth = 0,
    inLink = false,
  ): ReactNode {
    if (depth > 32) return null;
    if ("value" in node && node.nodeName === "#text") return node.value;
    if (!element(node)) return null;
    const tag = node.tagName;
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
            if (!hash) return <span key={i}>{children()}</span>;
            return (
              <a key={i} href={"#" + prefix + hash} title={title}>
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
        return (
          <div
            key={i}
            className={tag === "p" ? "ac-bio-p" : "ac-bio-group"}
            dir="auto"
            style={{ textAlign: align }}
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
            id={headingId(content(node))}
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
            <code>{content(node).replace(/\n$/, "")}</code>
          </pre>
        );
      case "code":
        return (
          <code key={i} dir="ltr">
            {content(node)}
          </code>
        );
      case "aside":
        return attr(node, "data-gfm-important") === "true" ? (
          <aside className="ac-bio-important" key={i} dir="auto">
            <p className="ac-bio-important-title">
              <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M8 5.25v3.5" strokeLinecap="round" />
                <circle cx="8" cy="8" r="6.25" />
                <circle cx="8" cy="11" r=".65" fill="currentColor" stroke="none" />
              </svg>
              {importantLabel}
            </p>
            {children()}
          </aside>
        ) : null;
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
              node.childNodes.some((c) => element(c) && c.tagName === "input")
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
        const sections = node.childNodes.filter(element).filter((n) =>
          ["thead", "tbody", "tfoot"].includes(n.tagName),
        );
        const rows = node.childNodes.filter(element).filter((n) => n.tagName === "tr");
        const headings =
          sections
            .find((s) => s.tagName === "thead")
            ?.childNodes.filter(element).find((n) => n.tagName === "tr")
            ?.childNodes.filter(element).filter((c) => c.tagName === "th") ?? [];
        const wide =
          headings.length >= 3 && headings.every((h) => content(h).trim());
        const renderRows = (nodes: RawNode[]) =>
          nodes.filter(element)
            .filter((n) => n.tagName === "tr")
            .map((row, r) => (
              <tr key={r}>
                {row.childNodes.filter(element)
                  .filter((n) => n.tagName === "th" || n.tagName === "td")
                  .map((cell, c) => {
                    const Cell = cell.tagName;
                    if (Cell !== "td" && Cell !== "th") return null;
                    return (
                      <Cell
                        key={c}
                        dir="auto"
                        data-label={
                          wide && Cell === "td" && headings[c]
                            ? content(headings[c])
                            : undefined
                        }
                        scope={Cell === "th" ? "col" : undefined}
                        style={{
                          textAlign: alignment(attr(cell, "align") ?? attr(row, "align") ?? attr(node, "align")),
                          width: widthValue(attr(cell, "width")),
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
            tabIndex={0}
          >
            <table style={{ width: widthValue(attr(node, "width")) }}>
              {sections.map((s, k) => {
                const Section =
                  s.tagName === "thead"
                    ? "thead"
                    : s.tagName === "tfoot"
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
    return parseFragment(bioMarkdown(text)).childNodes.map((n, i) => render(n, i));
  } catch {
    return <div className="ac-bio-plain">{text}</div>;
  }
}

export default function BioContent({ text, lang, prefix = "bio-", followInitialHash = false }: {
  text: string;
  lang: "ar" | "en";
  prefix?: string;
  followInitialHash?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const body = useMemo(() => renderBio(text, lang === "ar" ? "مهم" : "Important", prefix), [text, lang, prefix]);
  useEffect(() => {
    if (!followInitialHash) return;
    const scroll = () => {
      if (location.hash.length < 2) return;
      try {
        const fragment = decodeURIComponent(location.hash.slice(1));
        const target = Array.from(root.current?.querySelectorAll(".ac-bio-heading[id]") ?? [])
          .find((heading) => heading.id === fragment || heading.id === prefix + slug(fragment));
        target?.scrollIntoView({ block: "start" });
      } catch { /* Ignore malformed fragments. */ }
    };
    scroll();
    window.addEventListener("hashchange", scroll);
    return () => window.removeEventListener("hashchange", scroll);
  }, [body, followInitialHash, prefix]);
  return (
    <div ref={root} className="ac-bio" dir="auto">
      {body}
    </div>
  );
}
