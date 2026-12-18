import { marked, type Token, type Tokens } from "marked";
import { useMemo, type ReactNode } from "react";
import { bioImageOrigins } from "../../lib/bio-images";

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

function safeURL(raw: string) {
  try {
    const url = new URL(entities(raw));
    if (
      (url.protocol === "https:" || url.protocol === "http:") &&
      !url.username &&
      !url.password
    )
      return url;
  } catch {}
}

function plain(tokens: Token[] = []): string {
  return tokens
    .map((t) =>
      t.type === "html"
        ? ""
        : "tokens" in t && t.tokens
          ? plain(t.tokens)
          : "text" in t
            ? t.text
            : "",
    )
    .join("");
}
// Strip emoji and punctuation before turning spaces into hyphens. Preserve
// a leading hyphen in headings such as "🚀 Getting Started".
function slug(text: string) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[\uFE0E\uFE0F]/g, "")
    .replace(/[^\p{L}\p{N}\p{M} _-]/gu, "")
    .replace(/ /g, "-");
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
  function cell(c: Tokens.TableCell, key: number) {
    const Tag = c.header ? "th" : "td";
    return (
      <Tag
        key={key}
        scope={c.header ? "col" : undefined}
        dir="auto"
        style={{ textAlign: c.align ?? undefined }}
      >
        {render(c.tokens)}
      </Tag>
    );
  }
  // Use only the lexer. Build a fixed set of React elements, never user HTML.
  function render(tokens: Token[] = []): ReactNode {
    return tokens.map((token, i): ReactNode => {
      switch (token.type) {
        case "space":
        case "def":
          return null;
        case "paragraph":
          return (
            <p key={i} dir="auto">
              {render(token.tokens)}
            </p>
          );
        case "text":
          return token.tokens ? (
            <span key={i}>{render(token.tokens)}</span>
          ) : (
            entities(token.text)
          );
        case "escape":
          return token.text;
        case "br":
          return <br key={i} />;
        case "hr":
          return <hr key={i} />;
        case "strong":
        case "del":
        case "em": {
          const Tag = token.type;
          return <Tag key={i}>{render(token.tokens)}</Tag>;
        }
        case "heading": {
          const id = headingId(entities(plain(token.tokens)));
          return (
            <div
              key={i}
              className="ac-bio-heading"
              dir="auto"
              role="heading"
              aria-level={token.depth}
              tabIndex={-1}
              id={id}
            >
              {render(token.tokens)}
            </div>
          );
        }
        case "link": {
          const label = render(token.tokens);
          const title = token.title || undefined;
          if (token.href.startsWith("#")) {
            try {
              const hash = slug(decodeURIComponent(token.href.slice(1)));
              return (
                <a key={i} href={"#bio-" + hash} title={title}>
                  {label}
                </a>
              );
            } catch {
              return <span key={i}>{label}</span>;
            }
          }
          const url = safeURL(token.href);
          if (!url) return <span key={i}>{label}</span>;
          return (
            <a
              key={i}
              href={url.href}
              title={title}
              target="_blank"
              rel="noopener noreferrer nofollow ugc"
            >
              {label}
            </a>
          );
        }
        case "image": {
          const url = safeURL(token.href);
          const alt = entities(token.text);
          if (
            !url ||
            !bioImageOrigins.some(
              (origin) =>
                url.origin === origin ||
                (origin.endsWith("/") && url.href.startsWith(origin)),
            )
          )
            return alt;
          return (
            <img
              key={i}
              src={url.href}
              title={token.title || undefined}
              alt={alt}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
            />
          );
        }
        case "codespan":
          return (
            <code key={i} dir="ltr">
              {token.text}
            </code>
          );
        case "code":
          return (
            <pre key={i} dir="ltr">
              <code>{token.text}</code>
            </pre>
          );
        case "blockquote":
          return (
            <blockquote dir="auto" key={i}>
              {render(token.tokens)}
            </blockquote>
          );
        case "list": {
          const Tag = token.ordered ? "ol" : "ul";
          return (
            <Tag
              key={i}
              start={token.ordered ? Number(token.start) : undefined}
              dir="auto"
            >
              {render(token.items)}
            </Tag>
          );
        }
        case "list_item":
          return (
            <li key={i} className={token.task ? "ac-bio-task" : undefined}>
              {render(token.tokens)}
            </li>
          );
        case "checkbox":
          return (
            <input
              key={i}
              type="checkbox"
              checked={token.checked}
              disabled
              readOnly
            />
          );
        case "table":
          return (
            <div key={i} className="ac-bio-table" dir="auto">
              <table>
                <thead>
                  <tr>{token.header.map(cell)}</tr>
                </thead>
                <tbody>
                  {token.rows.map((row: Tokens.TableCell[], j: number) => (
                    <tr key={j}>{row.map(cell)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        case "html":
          return /^<br\s*\/?>$/i.test(token.text.trim()) ? (
            <br key={i} />
          ) : (
            token.text
          );
        default:
          return token.raw;
      }
    });
  }
  try {
    return render(marked.lexer(text, { gfm: true }));
  } catch {
    return <div className="ac-bio-plain">{text}</div>;
  }
}

export function Bio({ text }: { text: string }) {
  const body = useMemo(() => renderBio(text), [text]);
  return (
    <div className="ac-bio" dir="auto">
      {body}
    </div>
  );
}
