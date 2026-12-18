import { useEffect, useRef, useState } from "react";
import { ChevronDown, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import type { Reference } from "../../lib/models";
import { usePreferences } from "../Preferences";

type Props = {
  model: string;
  phase: string;
  duration?: number;
  summary?: string;
  reasoning?: string;
  searching?: boolean;
  sources?: Reference[];
  clock: number;
  latest: boolean;
};
function duration(ms: number, en: boolean) {
  const s = Math.max(1, Math.floor(ms / 1000));
  return s < 60
    ? s + (en ? "s" : " ث")
    : Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
export function Activity({
  model,
  phase,
  summary,
  reasoning,
  searching,
  sources,
  clock,
  duration: elapsed,
  latest,
}: Props) {
  const { t, en, lang } = usePreferences(false);
  const [manual, setOpen] = useState<boolean | null>(null);
  const pane = useRef<HTMLDivElement>(null),
    follow = useRef(true);
  const active = phase === "waiting" || phase === "thinking";
  const thought = !!reasoning?.trim();
  const thinking = phase === "thinking";
  const content = thought ? reasoning : summary;
  const open = manual ?? (active || latest);
  useEffect(() => {
    const el = pane.current;
    if (el && active && follow.current) el.scrollTop = el.scrollHeight;
  }, [content, active, open]);
  if (!active && !content && !elapsed && !sources) return null;
  const title =
    searching && active
      ? t("بحث في الأعمال المنشورة", "Searching public works")
      : !thought && summary
        ? t("ملخّص الحل", "Approach summary")
        : active
          ? thinking
            ? t("بيفكّر", "Thinking")
            : t("في انتظار الرد", "Waiting for a response")
          : elapsed
            ? t("فكّر لمدة", "Thought for")
            : t("التفكير", "Thinking");
  const label = (
    <>
      <span className="agent-caption">{title}</span>
      {(active || !!elapsed) && (
        <span className="agent-seconds">
          {duration(active ? clock : elapsed!, en)}
        </span>
      )}
    </>
  );
  return (
    <>
      {(active || content || !!elapsed) && (
        <div className={"agent-trace" + (active ? " live" : "")}>
          {content ? (
            <button
              type="button"
              className="agent-title"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
            >
              {label}
              <ChevronDown />
            </button>
          ) : (
            <div role="status" className="agent-title">
              {label}
            </div>
          )}
          {open && content && (
            <div
              className="agent-text"
              ref={pane}
              tabIndex={0}
              dir="auto"
              onScroll={(e) => {
                const el = e.currentTarget;
                follow.current =
                  el.scrollHeight - el.scrollTop - el.clientHeight < 24;
              }}
            >
              {content}
            </div>
          )}
          {active && !content && clock >= 15000 && !thinking && (
            <small>
              {t(
                model === "glm"
                  ? "مهلة GLM خمس دقايق. تقدر توقف الطلب وتجرّب وكيل تاني."
                  : "تقدر توقف الطلب وتجرّب وكيل تاني.",
                model === "glm"
                  ? "GLM can take up to 5 minutes. You can stop and retry with another agent."
                  : "You can stop and retry with another agent.",
              )}
            </small>
          )}
        </div>
      )}
      {!!sources?.length && (
        <div className="agent-refs">
          {sources.map((item) => (
            <Link key={item.path} href={"/" + lang + "/" + item.path}>
              <span dir="auto">{item.title}</span>
              <ArrowUpRight />
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
