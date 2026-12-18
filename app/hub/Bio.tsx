import type { ReactNode } from "react";

// A small Markdown subset for public profiles. Never interpret HTML or embed remote content.
function inline(line: string) {
  const nodes: ReactNode[] = [];
  const pattern =
    /\`([^\`]+)\`|\*\*([^*]+)\*\*|__([^_]+)__|~~([^~]+)~~|\*([^*]+)\*|(?<!\w)_([^_]+)_(?!\w)|(?<!!)\[([^\]]+)\]\((https?:\/\/[^\s()<>]+)\)/gi;
  let start = 0;
  for (const match of line.matchAll(pattern)) {
    const [raw, code, bold, boldAlt, strike, italic, italicAlt, label, href] =
      match;
    const i = match.index!;
    nodes.push(line.slice(start, i));
    start = i + raw.length;
    if (href) {
      try {
        const u = new URL(href);
        if (
          !u.username &&
          !u.password &&
          ["https:", "http:"].includes(u.protocol)
        ) {
          nodes.push(
            <a
              key={i}
              href={u.href}
              target="_blank"
              rel="noopener noreferrer nofollow ugc"
            >
              {label}
            </a>,
          );
          continue;
        }
      } catch {}
      nodes.push(raw);
    } else
      nodes.push(
        code ? (
          <code key={i} dir="ltr">
            {code}
          </code>
        ) : bold || boldAlt ? (
          <strong key={i}>{bold || boldAlt}</strong>
        ) : strike ? (
          <del key={i}>{strike}</del>
        ) : (
          <em key={i}>{italic || italicAlt}</em>
        ),
      );
  }
  nodes.push(line.slice(start));
  return nodes;
}
export function Bio({ text }: { text: string }) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i],
      key = i;
    if (/^\x60{3}/.test(line)) {
      const code = [];
      while (++i < lines.length && !/^\x60{3}/.test(lines[i]))
        code.push(lines[i]);
      blocks.push(
        <pre key={key} dir="ltr">
          {code.join("\n")}
        </pre>,
      );
      continue;
    }
    const list = /^[-*+]\s+/.test(line)
      ? /^[-*+]\s+/
      : /^\d+\.\s+/.test(line)
        ? /^\d+\.\s+/
        : null;
    if (list) {
      const Tag = /^\d/.test(line) ? "ol" : "ul";
      const items = [];
      while (i < lines.length && list.test(lines[i])) {
        items.push(
          <li key={i} dir="auto">
            {inline(lines[i].replace(list, ""))}
          </li>,
        );
        i++;
      }
      i--;
      blocks.push(<Tag key={key}>{items}</Tag>);
      continue;
    }
    const Tag = /^#{1,6}\s/.test(line)
      ? "h3"
      : /^>\s?/.test(line)
        ? "blockquote"
        : "div";
    blocks.push(
      <Tag key={key} dir="auto">
        {line ? inline(line.replace(/^(#{1,6}\s+|>\s?)/, "")) : <br />}
      </Tag>,
    );
  }
  return (
    <div dir="auto" className="ac-bio">
      {blocks}
    </div>
  );
}
