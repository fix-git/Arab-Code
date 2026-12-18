"use client";
import { useEffect, useState, useRef } from "react";
import {
  Check,
  Copy,
  CodeXml,
  Eye,
  Maximize,
  Search,
  ChevronDown,
  AppWindow,
  Timer as Clock,
  Palette as Swatch,
  Layers,
  FileCode2,
  PanelLeft,
  SunMedium,
  Pause,
  Play,
  X,
} from "lucide-react";
import Tour from "./Tour";
import Dunes from "./examples/Dunes";
import Palette from "./examples/Palette";
import Timer from "./examples/Timer";
type Props = { en: boolean; sources: string[] };
type DemoProps = Props & { item: number };
const files = ["Dunes.tsx", "Orbit.html", "Timer.tsx", "Palette.tsx"];
const names = [
  ["كثبان متحرّكة", "Moving dunes"],
  ["صفحة أوربت", "Orbit landing page"],
  ["مؤقّت التركيز", "Focus timer"],
  ["مولّد الألوان", "Palette generator"],
];
export function Demo({ item, sources, paused, en }: DemoProps & { paused?: boolean }) {
  switch (item) {
    case 1:
      return (
        <iframe
          tabIndex={-1}
          sandbox=""
          title={names[1][+en]}
          srcDoc={sources[1]}
        />
      );
    case 2:
      return <Timer />;
    case 3:
      return <Palette />;
    default:
      return <Dunes paused={paused} />;
  }
}

function Source({ text }: { text: string }) {
  const tokens = text.split(
    /("[^"\n]*"|'[^'\n]*'|\/\/[^\n]*|\b(?:const|function|let|return|import|export|default|from|if|for|new|type|number|string|true|false)\b)/g,
  );
  return (
    <pre dir="ltr" tabIndex={0}>
      <code>
        {tokens.map((token, i) =>
          i % 2 ? (
            <span
              key={i}
              className={
                token.startsWith("//")
                  ? "comment"
                  : /^['"]/.test(token)
                    ? "string"
                    : "keyword"
              }
            >
              {token}
            </span>
          ) : (
            token
          ),
        )}
      </code>
    </pre>
  );
}

function Viewer({
  item,
  en,
  sources,
  onExpand,
  onClose,
  initialCode = false,
  covered = false,
}: DemoProps & {
  onExpand?: (code: boolean) => void;
  onClose?: () => void;
  initialCode?: boolean;
  covered?: boolean;
}) {
  const [code, setCode] = useState(initialCode);
  const [paused, setPaused] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  useEffect(() => {
    setPaused(matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  useEffect(() => {
    if (copied) {
      const timer = setTimeout(() => setCopied(false), 1800);
      return () => clearTimeout(timer);
    }
  }, [copied]);
  const t = (ar: string, english: string) => (en ? english : ar);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sources[item]);
      setCopied(true);
      setCopyError(false);
    } catch {
      setCopyError(true);
    }
  };
  return (
    <div className={"viewer" + (onClose ? " expanded" : "")} dir="ltr">
      <div className="toolbar">
        <span className="filename">
          {!onClose && (
            <i className="traffic" aria-hidden="true">
              <i />
              <i />
              <i />
            </i>
          )}
          {files[item]}
        </span>
        <div className="tabs" dir={en ? "ltr" : "rtl"}>
          <button aria-pressed={!code} onClick={() => setCode(false)}>
            <Eye />
            {t("معاينة", "Preview")}
          </button>
          <button aria-pressed={code} onClick={() => setCode(true)}>
            <CodeXml />
            {t("الكود", "Code")}
          </button>
        </div>
        {onClose && (
          <button
            type="button"
            className="tool"
            aria-label={t("إغلاق", "Close")}
            onClick={onClose}
          >
            <X />
          </button>
        )}
      </div>
      <div className="stage">
        <div className="output" hidden={code}>
          <Demo {...{ item, en, sources }} paused={paused || covered || code} />
        </div>
        {code && <Source text={sources[item]} />}
      </div>
      <div className="player">
        <div className="language">
          <b className={item === 1 ? "html" : ""}>{item === 1 ? "H" : "TS"}</b>
          {item === 1 ? "HTML + CSS" : "TypeScript"}
        </div>
        <div className="actions">
          {code ? (
            <button className="copy" onClick={copy} aria-live="polite">
              {copied ? <Check /> : <Copy />}
              {copyError
                ? t("حدّد النص وانسخه يدويًا", "Select text to copy")
                : copied
                  ? t("تم النسخ", "Copied")
                  : t("نسخ الكود", "Copy code")}
            </button>
          ) : item === 0 ? (
            <button
              className="tool"
              aria-label={
                paused ? t("تشغيل", "Play") : t("إيقاف مؤقت", "Pause")
              }
              onClick={() => setPaused(!paused)}
            >
              {paused ? <Play /> : <Pause />}
            </button>
          ) : null}
          {onExpand && (
            <button
              className="tool"
              aria-label={t("تكبير المعاينة", "Expand preview")}
              onClick={() => onExpand(code)}
            >
              <Maximize />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function useExamples({ en, sources }: Props) {
  const [modal, setModal] = useState<{ item: number; code: boolean } | null>(
    null,
  );

  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!modal) return;
    const d = dialog.current!;
    d.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
      if (d.open) d.close();
    };
  }, [modal]);
  const t = (ar: string, english: string) => (en ? english : ar);
  const [filter, setFilter] = useState(0);
  const [query, setQuery] = useState("");
  const [more, setMore] = useState(false);
  const [interactive, setInteractive] = useState(false);
  const [chosen, setChosen] = useState(1);
  const input = useRef<HTMLInputElement>(null);
  const categories = [
    t("كل الأنواع", "All types"),
    t("صفحات ويب", "Web pages"),
    t("مشاريع كاملة", "Projects"),
    t("مقتطفات", "Snippets"),
  ];
  const examples = [
    {
      i: 1,
      icon: AppWindow,
      category: 1,
      lang: "HTML · CSS",
      label: t("صفحة هبوط", "Landing page"),
      detail: t(
        "واجهة فضائية بتأثير شروق الضوء",
        "A space-themed page with a glowing horizon",
      ),
      tags: "orbit website html css landing page فضاء ويب مواقع صفحات اوربت",
    },
    {
      i: 2,
      icon: Clock,
      category: 2,
      lang: "React · TypeScript",
      label: t("مؤقّت التركيز", "Focus timer"),
      detail: t(
        "عدّاد تنازلي لجلسات العمل والدراسة",
        "A countdown for work and study sessions",
      ),
      tags: "timer react project time pomodoro ساعة وقت مشاريع بومودورو",
    },
    {
      i: 3,
      icon: Swatch,
      category: 3,
      lang: "TypeScript",
      label: t("مولّد ألوان", "Color palette"),
      detail: t(
        "لوحات ألوان متناسقة بقيم HEX",
        "Matching swatches with HEX values",
      ),
      tags: "design colors colour palette الوان تصميم سكربت",
    },
    {
      i: 0,
      icon: SunMedium,
      category: 3,
      lang: "Canvas · TypeScript",
      label: t("كثبان متحرّكة", "Moving dunes"),
      detail: t(
        "رسم متحرك باستخدام Canvas",
        "A moving landscape drawn on canvas",
      ),
      tags: "dunes motion animation canvas رسم غروب حركة سكربت",
    },
  ];
  const normalize = (text: string) =>
    text
      .toLowerCase()
      .replace(/[\u064b-\u065f]/g, "")
      .replace(/[أإآ]/g, "ا")
      .replace(/ة/g, "ه")
      .trim();
  const terms = normalize(query).split(/\s+/);
  const results = examples.filter(
    (x) =>
      (!filter || x.category === filter) &&
      terms.every((term) =>
        normalize(
          [
            x.tags,
            x.label,
            x.detail,
            x.lang,
            files[x.i],
            ...names[x.i],
            categories[x.category],
          ].join(" "),
        ).includes(term),
      ),
  );
  const filtered = !!(query.trim() || filter);
  const current = examples.find((x) => x.i === chosen)!;
  const browser = useRef<HTMLDialogElement>(null);
  function focusSearch() {
    if (!browser.current?.open) browser.current?.showModal();
    input.current?.focus();
  }
  function choose(i: number) {
    browser.current?.close();
    setInteractive(true);
    setChosen(i);
    setCopied(null);
    setView("split");
    document.getElementById("explore")?.scrollIntoView({ block: "start" });
  }
  const [view, setView] = useState<"split" | "code" | "preview">("split");
  const [paused, setPaused] = useState(false);
  const [copied, setCopied] = useState<"ok" | "error" | null>(null);
  useEffect(() => {
    setPaused(matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  useEffect(() => {
    if (copied) {
      const delay = setTimeout(() => setCopied(null), 2200);
      return () => clearTimeout(delay);
    }
  }, [copied]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(sources[chosen]);
      setCopied("ok");
    } catch {
      setInteractive(true);
      setView("code");
      setCopied("error");
    }
  }
  useEffect(() => {
    function hotkey(e: KeyboardEvent) {
      if (
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k" &&
        !dialog.current?.open
      ) {
        e.preventDefault();
        focusSearch();
      }
    }
    document.addEventListener("keydown", hotkey);
    return () => document.removeEventListener("keydown", hotkey);
  }, []);
  const search = (
    <dialog
      ref={browser}
      aria-label={t("تصفّح المشاريع", "Browse projects")}
      className="finder"
      onClick={(e) => {
        if (e.target === e.currentTarget) browser.current?.close();
      }}
    >
      <div className="inside">
        <div className="findHead">
          <h3>{t("تصفّح المشاريع", "Browse projects")}</h3>
          <button
            aria-label={t("إغلاق", "Close")}
            onClick={() => browser.current?.close()}
          >
            <X />
          </button>
        </div>
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (results.length) choose(results[0].i);
          }}
        >
          <div className="field">
            <Search />
            <input
              ref={input}
              aria-label={t("البحث في المشاريع", "Search projects")}
              placeholder={t(
                "ابحث عن مشروع، صفحة ويب أو مقتطف كود…",
                "Search for a project, web page or code snippet…",
              )}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setQuery("");
              }}
            />
            {query ? (
              <button
                type="button"
                aria-label={t("مسح البحث", "Clear search")}
                onClick={() => {
                  setQuery("");
                  input.current?.focus();
                }}
              >
                <X />
              </button>
            ) : (
              <kbd dir="ltr">Ctrl K</kbd>
            )}
          </div>
          <div className="options">
            <label>
              <Layers />
              {categories[filter]}
              <ChevronDown />
              <select
                aria-label={t("نوع المشروع", "Project type")}
                value={filter}
                onChange={(e) => setFilter(Number(e.target.value))}
              >
                {categories.map((category, i) => (
                  <option key={i} value={i}>
                    {category}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit" className="action" disabled={!results.length}>
              {filtered
                ? t("فتح النتيجة", "Open result")
                : t("فتح المشروع", "Open project")}
            </button>
          </div>
        </form>
        <div className="suggestions" aria-live="polite">
          {results
            .slice(0, filtered || more ? 4 : 3)
            .map(({ i, label, icon: Icon, detail, lang }) => (
              <button className="result" key={i} onClick={() => choose(i)}>
                <Icon />
                <strong>{label}</strong>
                <span>{detail}</span>
                <small dir="ltr">{lang.split(" · ")[0]}</small>
              </button>
            ))}
          {!results.length ? (
            <div className="empty">
              {t("لم نجد مشروعًا مطابقًا.", "No matching projects.")}{" "}
              <button
                onClick={() => {
                  setFilter(0);
                  setQuery("");
                  focusSearch();
                }}
              >
                {t("عرض الكل", "Show all")}
              </button>
            </div>
          ) : !filtered ? (
            <button
              className="more"
              aria-expanded={more}
              onClick={() => setMore(!more)}
            >
              <ChevronDown />
              {more ? t("عرض أقل", "Show less") : t("عرض المزيد", "View more")}
            </button>
          ) : null}
        </div>
      </div>
    </dialog>
  );
  const gallery = (
    <section id="explore" aria-label={t("كيف تعمل المنصة؟", "How it works")}>
      {!interactive ? (
        <Tour en={en} onTry={() => setInteractive(true)} />
      ) : (
        <div className="studio">
          <div className="workspace">
            <div className="workbar">
              <label className="selector">
                <current.icon />
                {current.label}
                <ChevronDown />
                <select
                  value={chosen}
                  aria-label={t("اختر المشروع", "Choose a project")}
                  onChange={(e) => choose(Number(e.target.value))}
                >
                  {examples.map((x) => (
                    <option value={x.i} key={x.i}>
                      {x.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="modes">
                {(
                  [
                    ["split", PanelLeft, t("عرض مزدوج", "Split")],
                    ["preview", Eye, t("المعاينة", "Preview")],
                    ["code", CodeXml, t("الكود", "Code")],
                  ] as const
                ).map(([mode, Icon, label]) => (
                  <button
                    aria-label={label}
                    key={mode}
                    title={label}
                    aria-pressed={view === mode}
                    onClick={() => setView(mode)}
                  >
                    <Icon />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
              <button
                className="copyCode"
                aria-label={
                  copied === "ok"
                    ? t("تم النسخ", "Copied")
                    : t("نسخ الكود", "Copy code")
                }
                onClick={copy}
                aria-live="polite"
              >
                {copied === "ok" ? <Check /> : <Copy />}
                <span>
                  {copied === "ok"
                    ? t("تم النسخ", "Copied")
                    : copied === "error"
                      ? t("انسخ يدويًا", "Select to copy")
                      : t("نسخ الكود", "Copy code")}
                </span>
              </button>
            </div>
            <div className={"panes " + view} dir="ltr">
              {view !== "preview" && (
                <div className="pane codePane">
                  <div className="paneTitle">
                    <FileCode2 />
                    {files[chosen]}
                    <button
                      aria-label={t("تكبير الكود", "Expand code")}
                      onClick={() => setModal({ item: chosen, code: true })}
                    >
                      <Maximize />
                    </button>
                  </div>
                  <div className="codebox" key={chosen}>
                    <Source text={sources[chosen]} />
                  </div>
                </div>
              )}
              {view !== "code" && (
                <div className="pane previewPane">
                  <div className="paneTitle">
                    <i className="traffic">
                      <i />
                      <i />
                      <i />
                    </i>
                    <span>
                      arab.code / {files[chosen].split(".")[0].toLowerCase()}
                    </span>
                    {chosen === 0 && (
                      <button
                        aria-label={
                          paused ? t("تشغيل", "Play") : t("إيقاف مؤقت", "Pause")
                        }
                        onClick={() => setPaused(!paused)}
                      >
                        {paused ? <Play /> : <Pause />}
                      </button>
                    )}
                    <button
                      aria-label={t("تكبير المعاينة", "Expand preview")}
                      onClick={() => setModal({ item: chosen, code: false })}
                    >
                      <Maximize />
                    </button>
                  </div>
                  <div className="live">
                    <Demo
                      item={chosen}
                      en={en}
                      sources={sources}
                      paused={paused || !!modal}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      <div className="tourSwitch">
        <button
          onClick={() => {
            setInteractive(!interactive);
            document.getElementById("explore")?.scrollIntoView();
          }}
        >
          {interactive ? <Play /> : <CodeXml />}
          {interactive
            ? t("العودة للفيديو", "Back to video")
            : t("جرّب المثال بنفسك", "Try the live example")}
        </button>
      </div>
      <div className="steps wrap">
        <button onClick={focusSearch}>
          <Search />
          <strong>{t("اختر مشروعًا", "Choose a project")}</strong>
          <span>
            {t(
              "تصفّح الأمثلة أو ابحث باسم المشروع أو لغة البرمجة.",
              "Browse examples or search by name or language.",
            )}
          </span>
        </button>
        <button onClick={() => setModal({ item: chosen, code: false })}>
          <Eye />
          <strong>{t("جرّب المعاينة", "Try the preview")}</strong>
          <span>
            {t(
              "افتح المشروع بالحجم الكامل وجرّبه من متصفحك.",
              "Open the full preview and try it in your browser.",
            )}
          </span>
        </button>
        <button onClick={copy} aria-live="polite">
          {copied === "ok" ? <Check /> : <Copy />}
          <strong>
            {copied === "ok"
              ? t("تم نسخ الكود", "Code copied")
              : copied === "error"
                ? t("حدّد الكود وانسخه يدويًا", "Select the code to copy")
                : t("انسخ الكود", "Copy the code")}
          </strong>
          <span>
            {t(
              "خذ الكود المصدري للمثال وعدّله في محرّرك.",
              "Take the example source and adapt it in your editor.",
            )}
          </span>
        </button>
      </div>
    </section>
  );
  const popup = (
    <dialog
      ref={dialog}
      aria-label={modal ? names[modal.item][+en] : undefined}
      onClose={() => setModal(null)}
      onClick={(e) => {
        if (e.target === e.currentTarget) dialog.current?.close();
      }}
    >
      {modal && (
        <Viewer
          item={modal.item}
          initialCode={modal.code}
          {...{ en, sources }}
          onClose={() => dialog.current?.close()}
        />
      )}
    </dialog>
  );
  return {
    search,
    gallery,
    popup,
    focusSearch,
    tryDemo: () => setInteractive(true),
  };
}
