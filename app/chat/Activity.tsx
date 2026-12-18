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
  phase: string;
  mode: string;
  duration?: number;
  summary?: string;
  searching?: boolean;
  sources?: Reference[];
  clock: number;
};
function duration(ms: number, en: boolean) {
  const s = Math.max(1, Math.floor(ms / 1000));
  return s < 60
    ? s + (en ? "s" : " ث")
    : Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
}
export function Activity({
  phase,
  mode,
  summary,
  searching,
  sources,
  clock,
  duration: elapsed,
}: Props) {
  const { t, en, lang } = usePreferences(false);
  const [manual, setOpen] = useState<boolean | null>(null);
  const active = phase === "waiting" || phase === "thinking";
  const open = manual ?? active;
  const thinking = phase === "thinking";
  const details = Boolean(elapsed || summary || sources);
  if (!active && !details) return null;
  const title = searching
    ? t("بيدوّر في الأعمال المنشورة", "Searching public works")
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
            {active && clock >= 15000 && !thinking && (
              <small>
                {t(
                  "تقدر توقف الطلب وتجرّب وكيل تاني.",
                  "You can stop and retry with another agent.",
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
