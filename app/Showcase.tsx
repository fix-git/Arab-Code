"use client";
import { useEffect, useState, useRef } from "react";
import {
  Check,
  Copy,
  CodeXml,
  Eye,
  Maximize,
  Pause,
  Play,
  X,
} from "lucide-react";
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
const kinds = [
  ["الكل", "All"],
  ["صفحات ويب", "Web pages"],
  ["مشاريع كاملة", "Projects"],
  ["مقتطفات", "Snippets"],
];

function Demo({ item, sources, paused, en }: DemoProps & { paused?: boolean }) {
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
  const [filter, setFilter] = useState(0);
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
  const hero = (
    <div className="frame">
      <Viewer
        {...{ en, sources }}
        item={0}
        covered={!!modal}
        onExpand={(code) => setModal({ item: 0, code })}
      />
    </div>
  );
  const gallery = (
    <section id="explore" className="wrap block">
      <div className="sectionHead">
        <h2>{en ? "Explore projects" : "استكشف المشاريع"}</h2>
        <div className="filters">
          {kinds.map(([ar, eng], i) => (
            <button
              key={i}
              aria-pressed={filter === i}
              onClick={() => setFilter(i)}
            >
              {en ? eng : ar}
            </button>
          ))}
        </div>
      </div>
      <div className="cards">
        {[1, 2, 3]
          .filter((i) => !filter || filter === i)
          .map((i) => (
            <article key={i} className="project">
              <div inert aria-hidden="true" className="thumbnail" dir="ltr">
                <Demo item={i} en={en} sources={sources} />
              </div>
              <div className="cardline">
                <div>
                  <h3>
                    <button onClick={() => setModal({ item: i, code: false })}>
                      {names[i][+en]}
                    </button>
                  </h3>
                  <span dir="ltr">
                    {["", "HTML · CSS", "React · TypeScript", "TypeScript"][i]}
                  </span>
                </div>
                <CodeXml />
              </div>
            </article>
          ))}
      </div>
      <p className="caption">
        {en
          ? "Interactive examples by Arab code. Open a project to try it and copy its source."
          : "أمثلة تفاعلية من Arab code. افتح أي مشروع لتجربته ونسخ الكود."}
      </p>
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
  return { hero, gallery, popup };
}
