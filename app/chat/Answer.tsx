import { Draft } from "./Draft";
import { memo, useState } from "react";
import { Check, Copy } from "lucide-react";
export function CopyText({ text, en }: { text: string; en: boolean }) {
  const [state, set] = useState("");
  const label = en ? "Copy" : "نسخ";
  return (
    <button
      className="talk-icon"
      title={label}
      aria-label={label}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          set("ok");
        } catch {
          set("error");
        }
        setTimeout(() => set(""), 1800);
      }}
    >
      {state === "ok" ? <Check /> : <Copy />}
      {state === "error" && (en ? "Failed" : "تعذّر النسخ")}
    </button>
  );
}
function inline(value: string) {
  return value.split(/(\x60[^\x60\n]+\x60|\*\*[^*\n]+\*\*)/g).map((part, i) =>
    i % 2 ? (
      part.startsWith("**") ? (
        <strong key={i}>{part.slice(2, -2)}</strong>
      ) : (
        <code key={i} dir="ltr">
          {part.slice(1, -1)}
        </code>
      )
    ) : (
      part
    ),
  );
}
export const Answer = memo(function Answer({
  value,
  en,
  complete,
}: {
  value: string;
  complete: boolean;
  en: boolean;
}) {
  const blocks = value.split("\x60\x60\x60");
  return (
    <div className="talk-answer">
      {blocks.map((block, i) => {
        if (i % 2) {
          const n = block.indexOf("\n");
          const lang =
            n >= 0 && /^[\w#+.-]{0,20}$/.test(block.slice(0, n).trim())
              ? block.slice(0, n).trim()
              : "";
          const code = (lang ? block.slice(n + 1) : block).replace(
            /^\n|\n$/g,
            "",
          );
          return (
            <div key={i} dir="ltr" className="talk-snippet">
              <div>
                {lang || "code"}
                <CopyText text={code} en={en} />
              </div>
              <pre>
                <code>{code}</code>
              </pre>
              {complete && i < blocks.length - 1 && (
                <Draft code={code} language={lang} />
              )}
            </div>
          );
        }
        return (
          <div key={i}>
            {block.split("\n").map((line, j) =>
              /^#{1,6}\s/.test(line) ? (
                <h3 key={j} dir="auto">
                  {inline(line.replace(/^#+\s+/, ""))}
                </h3>
              ) : (
                <div className={line ? "" : "talk-gap"} dir="auto" key={j}>
                  {inline(line.replace(/^[-*] /, "• "))}
                </div>
              ),
            )}
          </div>
        );
      })}
    </div>
  );
});
