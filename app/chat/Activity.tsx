import { useState } from "react";
import {
  ChevronDown,
  Check,
  Search,
  Waypoints,
  ArrowUpRight,
  Hourglass,
} from "lucide-react";
import Link from "next/link";
import type { Reference } from "../../lib/models";
import { usePreferences } from "../Preferences";

type Props = {
  model: string;
  phase: string;
  mode: string;
  duration?: number;
  summary?: string;
  searching?: boolean;
  sources?: Reference[];
  clock: number;
  contextPairs?: number;
  question: string;
  answer: string;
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
  mode,
  summary,
  searching,
  sources,
  clock,
  contextPairs,
  question,
  answer,
  duration: elapsed,
}: Props) {
  const { t, en, lang } = usePreferences(false);
  const [manual, setOpen] = useState<boolean | null>(null);
  const active = phase === "waiting" || phase === "thinking";
  const open = manual ?? active;
  const thinking = phase === "thinking";
  const details = Boolean(elapsed || summary || sources);
  if (!active && !details) return null;
  const fenced = question.includes("\x60\x60\x60");
  const languages =
    phase === "done"
      ? [
          ...new Set(
            Array.from(
              answer.matchAll(/(?:^|\n)\x60\x60\x60([\w#+.-]{1,20})\s*\n/g),
              (m) => m[1],
            ),
          ),
        ].slice(0, 4)
      : [];
  const title = searching
    ? t("بيدوّر في الأعمال المنشورة", "Searching public works")
    : active && summary
      ? t("ملخّص الحل", "Approach")
      : active
        ? thinking
          ? t("بيفكّر", "Thinking")
          : t("في انتظار الرد", "Waiting for a response")
        : elapsed
          ? t("فكّر لمدة", "Thought for")
          : t("خطوات التنفيذ", "Activity");
  return (
    <>
      <div className={"agent-trace" + (active ? " live" : "")}>
        <button
          type="button"
          className="agent-title"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <span className="agent-orbit" aria-hidden="true">
            {searching ? (
              <Search />
            ) : active && !thinking ? (
              <Hourglass />
            ) : (
              <Waypoints />
            )}
          </span>
          <span className="agent-caption">{title}</span>
          {(active || !!elapsed) && (
            <span className="agent-seconds" dir={en ? "ltr" : "rtl"}>
              {duration(active ? clock : elapsed!, en)}
            </span>
          )}
          <ChevronDown />
        </button>
        {open && (
          <div className="agent-path">
            {!!contextPairs && (
              <div className="agent-step">
                <Check />
                <span>
                  {t("الرسائل السابقة المرفقة", "Prior messages included")} ·{" "}
                  {contextPairs * 2}
                </span>
              </div>
            )}
            {fenced && (
              <div className="agent-step">
                <Check />
                <span>
                  {t(
                    "تم إرفاق الكود مع الطلب",
                    "Included the code in the request",
                  )}
                </span>
              </div>
            )}
            {sources && (
              <div className="agent-step">
                <Search />
                <span>
                  {t("نتائج البحث في المنصة", "Platform search results")} ·{" "}
                  {sources.length}
                </span>
              </div>
            )}
            {summary && (
              <div className="agent-step">
                <Check />
                <p dir="auto">{summary}</p>
              </div>
            )}
            {active && !summary && (
              <div className="agent-step">
                <span className="agent-pulse" />
                <div className="agent-pending" role="status">
                  <span>
                    {searching
                      ? t("مراجعة الفهرس العام", "Checking the public catalog")
                      : thinking
                        ? mode
                        : t(
                            "تم إرسال الطلب للوكيل",
                            "Request sent to the agent",
                          )}
                  </span>
                  <div className="agent-loading" aria-hidden="true">
                    <i />
                    <i />
                  </div>
                </div>
              </div>
            )}
            {!active && !!elapsed && !summary && (
              <div className="agent-step">
                <Check />
                <span>{mode}</span>
              </div>
            )}
            {!!languages.length && (
              <div className="agent-step">
                <Check />
                <span>
                  {t("الكود المقترح", "Suggested code")} ·{" "}
                  <bdi>{languages.join(" · ")}</bdi>
                </span>
              </div>
            )}
            {active && clock >= 15000 && !thinking && (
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
      </div>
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
