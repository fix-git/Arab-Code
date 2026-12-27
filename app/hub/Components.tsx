import { createContext, useContext, useEffect, useRef, useState } from "react";
import {
  Check,
  Copy as CopyIcon,
  FileCode,
  Heart,
  MessageCircle,
  ArrowUpRight,
  Download,
  Pin,
} from "lucide-react";
import Link from "next/link";
import { codeCoverPalette } from "../../lib/code-cover";
import { demos, types, type Work, type FileItem } from "../../lib/hub";
import { Demo } from "../Showcase";
import { usePreferences } from "../Preferences";
import type { Run } from "./pages";
import SpotlightCard from "./SpotlightCard";
import { previewSizes, usePreviewWidth } from "./PreviewViewport";
import "./Bookmark.css";
export function useText() {
  const { t, en, lang } = usePreferences(false);
  return { t, en, path: (s: string) => "/" + lang + "/" + s };
}
export const demoNames = [
  "كثبان متحرّكة",
  "صفحة أوربت",
  "مؤقّت التركيز",
  "مولّد الألوان",
];
export const titleOf = (w: Work, en: boolean) =>
  (!en &&
    (w.id === "journal"
      ? "دفتر الرحلات"
      : w.id === "currency"
        ? "تنسيق العملات"
        : demoNames[demos.indexOf(w.id)])) ||
  w.title;
export function Empty({
  children,
  href,
  label,
}: {
  children: React.ReactNode;
  href?: string;
  label?: string;
}) {
  return (
    <div className="ac-empty">
      <FileCode />
      <p>{children}</p>
      {href && (
        <Link className="ac-btn" href={href}>
          {label}
        </Link>
      )}
    </div>
  );
}
function CardThumbnail({ id, revision, title }: { id: string; revision: number; title: string }) {
  const { ref: anchor, width } = usePreviewWidth();
  const [pcWidth, pcHeight] = previewSizes.pc;
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!anchor.current) return;
    if (!("IntersectionObserver" in window)) {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "80px" });
    observer.observe(anchor.current);
    return () => observer.disconnect();
  }, []);
  const [markup, setMarkup] = useState("");
  useEffect(() => {
    if (!visible) return;
    const controller = new AbortController();
    setMarkup("");
    fetch(`/project-thumbnail?id=${encodeURIComponent(id)}&v=${revision}`, {
      signal: controller.signal, credentials: "omit", redirect: "error",
    }).then(async response => {
      if (response.status !== 200) return;
      const html = await response.text();
      if (!controller.signal.aborted && html.startsWith("<!doctype html><html")) {
        setMarkup(html.replace("<!doctype html>", `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">`));
      }
    }).catch(() => { /* Keep the project cover on network failure. */ });
    return () => controller.abort();
  }, [visible, id, revision]);
  return (
    <div className="ac-card-preview" ref={anchor} aria-hidden="true" inert>
      {markup && (
        <iframe
          title={title}
          tabIndex={-1}
          sandbox=""
          style={{ width: pcWidth, height: pcHeight, transform: `scale(${width / pcWidth})` }}
          referrerPolicy="no-referrer"
          srcDoc={markup}
        />
      )}
    </div>
  );
}

export function Art({
  w,
  sources,
  interactive = false,
}: {
  w: Work;
  sources: string[];
  interactive?: boolean;
}) {
  const { en, t } = useText(),
    n = demos.indexOf(w.id);
  if (n !== -1)
    return (
      <div className="ac-art" dir="ltr" inert={!interactive}>
        <Demo item={n} sources={sources} en={en} />
      </div>
    );
  const isCode = w.kind !== "post" && w.kind !== "product";
  return (
    <div
      className={"ac-art ac-cover ac-" + w.kind + (isCode ? " ac-code-cover" : "")}
      data-palette={isCode ? codeCoverPalette(w.id) : undefined}
    >
      <span dir="ltr">{w.tech || types(t)[w.kind]}</span>
      <strong dir="auto">{w.title}</strong>
      <small dir="ltr">@{w.handle}</small>
      {!!w.live && !w.price && w.kind !== "post" && w.kind !== "product" && (
        <CardThumbnail
          id={w.id}
          revision={w.updated}
          title={t("معاينة المشروع على الكارت", "Project card preview")}
        />
      )}
    </div>
  );
}
export function LikeButton({
  liked,
  count,
  onLike,
  disabled = false,
}: {
  liked: boolean;
  count: number;
  onLike: () => void;
  disabled?: boolean;
}) {
  const { t } = useText();
  const label = liked ? t("إلغاء الإعجاب", "Unlike") : t("إعجاب", "Like");
  return (
    <button
      type="button"
      className="ac-like"
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-pressed={liked}
      onClick={onLike}
    >
      <Heart />
      {count}
    </button>
  );
}

export function MarkButton({
  w,
  run,
  like = false,
}: {
  w: Work;
  run: Run;
  like?: boolean;
}) {
  const { t } = useText();
  const selected = !!(like ? w.liked : w.saved);
  const mark = () =>
    run({
      type: "mark",
      kind: like ? "like" : "save",
      on: !selected,
      item: w.id,
    });
  if (like)
    return <LikeButton liked={selected} count={w.likes} onLike={mark} />;
  const label = selected ? t("إزالة من المحفوظات", "Unsave") : t("حفظ", "Save");
  return (
    <button
      className="ui-bookmark"
      aria-label={label}
      title={label}
      aria-pressed={selected}
      onClick={mark}
    >
      <span className="bookmark" aria-hidden="true">
        <svg viewBox="0 0 32 32">
          <path d="M27 4v27a1 1 0 0 1-1.625.781L16 24.281l-9.375 7.5A1 1 0 0 1 5 31V4a4 4 0 0 1 4-4h14a4 4 0 0 1 4 4z" />
        </svg>
      </span>
    </button>
  );
}
export const PinAccess = createContext(false);
export function PinButton({ w, run }: { w: Work; run: Run }) {
  const { t } = useText();
  const allowed = useContext(PinAccess);
  if (!allowed || !w.live) return null;
  const pinned = !!w.pinned;
  const label = pinned ? t("إلغاء التثبيت", "Unpin") : t("تثبيت", "Pin");
  return (
    <button
      type="button"
      className="ac-pin ui-bookmark"
      aria-label={label}
      title={label}
      aria-pressed={pinned}
      onClick={() => run({ type: "pin", item: w.id, on: !pinned })}
    >
      <Pin />
    </button>
  );
}

export function PinnedBadge({ w }: { w: Work }) {
  const { t } = useText();
  if (!w.pinned) return null;
  return (
    <span className="ac-pinned-badge">
      <Pin aria-hidden="true" />
      {t("مثبّت", "Pinned")}
    </span>
  );
}

export const Discussion = createContext<{
  open: (id: string) => void;
  counts: Record<string, number>;
}>({ open: () => {}, counts: {} });
export function CommentButton({
  w,
  full = false,
}: {
  w: Work;
  full?: boolean;
}) {
  const { t } = useText(),
    { open, counts } = useContext(Discussion);
  const count = counts[w.id] ?? w.replies;
  return (
    <button
      type="button"
      className="ac-comments-trigger"
      aria-haspopup="dialog"
      aria-label={t("التعليقات", "Comments") + " (" + count + ")"}
      data-discussion={w.id} onClick={e => {e.currentTarget.focus({preventScroll:true});open(w.id)}}
    >
      <MessageCircle /> {count} {full && t("تعليق", "Comments")}
    </button>
  );
}
export function Grid({
  items,
  sources,
  run,
  renderAuthor,
}: {
  items: Work[];
  sources: string[];
  run: Run;
  renderAuthor?: (work: Work) => React.ReactNode;
}) {
  const { path, en, t } = useText();
  const [count, more] = useState(12);
  return (
    <>
      <div className="ac-grid">
        {items.slice(0, count).map((w) => {
          const href = path((w.live ? "work/" : "studio/") + w.id);
          return (
            <SpotlightCard
              className="ac-card"
              key={w.id}
              spotlightColor="#cc785c"
              intensity={0.18}
              borderGlow={0}
              proximity={0}
              grain={0}
            >
              <Link
                className="ac-thumb"
                href={href}
                aria-label={titleOf(w, en)}
              >
                <Art w={w} sources={sources} />
                <span>
                  <ArrowUpRight />
                </span>
              </Link>
              <div className="ac-cardinfo">
                <div>
                  <Link href={href} dir="auto">
                    {titleOf(w, en)}
                  </Link>
                  <PinnedBadge w={w} />
                  <small dir="ltr">{w.tech || types(t)[w.kind]}</small>
                </div>
                {w.price > 0 ? <b dir="ltr">${w.price}</b> : null}
                {w.live ? (
                  <>
                    <PinButton w={w} run={run} />
                    <MarkButton w={w} run={run} />
                  </>
                ) : (
                  <small>{t("مسودة", "Draft")}</small>
                )}
              </div>
              {renderAuthor && w.live ? (
                <div className="ac-meta ac-explore-meta" dir="rtl">
                  <Link className="ac-explore-author" href={path("u/" + w.handle)}>
                    {renderAuthor(w)}
                  </Link>
                  <div className="ac-explore-reactions">
                    <MarkButton w={w} run={run} like />
                    <CommentButton w={w} />
                  </div>
                </div>
              ) : (
                <div className="ac-meta">
                  <Link dir="ltr" href={path("u/" + w.handle)}>
                    @{w.handle}
                  </Link>
                  {!!w.live && (
                    <>
                      <MarkButton w={w} run={run} like />
                      <CommentButton w={w} />
                    </>
                  )}
                </div>
              )}
            </SpotlightCard>
          );
        })}
      </div>
      {count < items.length && (
        <button className="ac-btn ac-more" onClick={() => more(count + 12)}>
          {t("عرض المزيد", "Show more")}
        </button>
      )}
    </>
  );
}
export function Copy({ value }: { value: string }) {
  const [done, D] = useState(""),
    { t } = useText();
  return (
    <button
      className="ac-soft"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          D("ok");
        } catch {
          D("fail");
        }
        setTimeout(() => D(""), 1800);
      }}
    >
      {done === "ok" ? <Check /> : <CopyIcon />}
      {done === "ok"
        ? t("تم النسخ", "Copied")
        : done
          ? t("تعذّر النسخ", "Copy failed")
          : t("نسخ", "Copy")}
    </button>
  );
}
export function DownloadFile({ file }: { file: FileItem }) {
  const { t } = useText();
  return (
    <button
      className="ac-soft"
      onClick={() => {
        const a = document.createElement("a");
        a.download = file.name.split("/").pop() || "code.txt";
        a.href = URL.createObjectURL(
          new Blob([file.code], { type: "text/plain" }),
        );
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }}
    >
      <Download />
      {t("تنزيل", "Download")}
    </button>
  );
}
