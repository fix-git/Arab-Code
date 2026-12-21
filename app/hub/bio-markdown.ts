import { Marked, type Tokens } from "marked";
import { Tokenizer, type Token } from "parse5";

// Raw HTML has a narrower allowlist than elements emitted by the Markdown
// parser. In particular, user HTML can never add SVG, a checkbox, IDs or CSS.
const rawAttributes = new Map<string, ReadonlySet<string>>([
  ["div", new Set(["align"])], ["p", new Set(["align"])],
  ["h1", new Set(["align"])], ["h3", new Set(["align"])],
  ["img", new Set(["width", "alt", "src"])], ["br", new Set()],
  ["table", new Set(["align", "width"])], ["tr", new Set(["align"])],
  ["td", new Set(["align", "width"])], ["b", new Set()],
  ["a", new Set(["href"])],
]);
const blocked = new Set([
  "script", "style", "iframe", "object", "embed", "svg", "math",
  "textarea", "title", "template", "form", "noscript", "xmp", "plaintext",
]);
const voidTags = new Set(["img", "br", "embed"]);
function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!,
  );
}

function cleanRaw(markup: string) {
  const out: string[] = [];
  const skip: string[] = [];
  const chars = (token: Token.CharacterToken) => {
    if (!skip.length) out.push(escapeHtml(token.chars));
  };
  // Marked emits raw HTML start and end tags separately inside paragraphs.
  // Tokenize without a DOM tree so an allowed closing tag survives until
  // the combined Markdown document is parsed and reconstructed as React.
  const tokenizer = new Tokenizer({}, {
    onStartTag({ tagName, attrs }) {
      if (blocked.has(tagName) && !voidTags.has(tagName)) skip.push(tagName);
      if (skip.length) return;
      const permitted = rawAttributes.get(tagName);
      if (!permitted) return;
      out.push("<" + tagName + attrs
        .filter(({ name }) => permitted.has(name))
        .map(({ name, value }) => ' ' + name + '="' + escapeHtml(value) + '"')
        .join("") + ">");
    },
    onEndTag({ tagName }) {
      if (skip.length) {
        if (skip.at(-1) === tagName) skip.pop();
        return;
      }
      if (rawAttributes.has(tagName) && !voidTags.has(tagName)) out.push("</" + tagName + ">");
    },
    onCharacter: chars,
    onWhitespaceCharacter: chars,
    onNullCharacter() {},
    onComment() {},
    onDoctype() {},
    onEof() {},
  });
  // Read pasted typographic attribute quotes as ASCII, without changing prose.
  tokenizer.write(markup.replace(/<(?:p|div|img|a|h[13]|table|tr|td)\s[^<>]*>/gi,
    (tag) => tag.replace(/[“”]/g, '"').replace(/[‘’]/g, "'")), true);
  return out.join("");
}

const md = new Marked({
  gfm: true,
  renderer: {
    html({ text }: Tokens.HTML | Tokens.Tag) {
      return cleanRaw(text);
    },
    blockquote({ tokens, text }: Tokens.Blockquote) {
      const prefix = /^\[!IMPORTANT\][\t ]*(?:\n|$)/i;
      if (!prefix.test(text)) return false;
      const [first, ...rest] = tokens;
      if (first?.type !== "paragraph") return false;
      const [lead, ...inline] = (first as Tokens.Paragraph).tokens;
      if (lead?.type !== "text" || !prefix.test((lead as Tokens.Text).text)) return false;
      const remainder = (lead as Tokens.Text).text.replace(prefix, "");
      const body = [...(remainder || inline.length ? [{
        ...first,
        tokens: [...(remainder ? [{ ...lead, raw: remainder, text: remainder }] : []), ...inline],
      } as Tokens.Paragraph] : []), ...rest];
      return '<aside data-gfm-important="true">' + this.parser.parse(body) + "</aside>\n";
    },
  },
});

export const bioMarkdown = (text: string) => md.parse(text, { async: false }) as string;
