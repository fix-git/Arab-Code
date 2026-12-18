import { Byline } from "./Profile";
import { useDecision } from "../Decision";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  FolderCode,
  PanelsTopLeft,
  Braces,
  Blocks,
  MessagesSquare,
  PackagePlus,
  ArrowUpRight,
  Plus,
  Trash2,
  Upload,
  LockKeyhole,
  CodeXml,
  Eye,
  Pencil,
  File,
  Send,
} from "lucide-react";
import {
  types,
  kinds,
  demos,
  maxBytes,
  type Kind,
  type Snapshot,
  type FileItem,
  type DocumentData,
} from "../../lib/hub";
import type { Run } from "./pages";
import {
  useText,
  Copy,
  DownloadFile,
  MarkButton,
  Art,
  titleOf,
  Preview,
} from "./Components";
const icons = [
  FolderCode,
  PanelsTopLeft,
  Braces,
  Blocks,
  MessagesSquare,
  PackagePlus,
];
export function Creation({ compact = false }) {
  const { t, path } = useText();
  const desc = [
    t(
      "ارفع عدة ملفات نصية أو ابدأ من الصفر",
      "Import source files or start fresh",
    ),
    t("حرّر HTML وCSS وJavaScript", "Edit HTML, CSS and JavaScript"),
    t("دالة أو سكربت قصير بأي لغة", "A function or script in any language"),
    t("شارك عنصرًا من واجهتك", "Share a reusable interface element"),
    t("انشر سؤالًا أو ابدأ نقاشًا", "Ask a question or start a discussion"),
    t("اعرض مشروعك وحدد سعره", "List your project and set a price"),
  ];
  return (
    <section className={"ac-kinds " + (compact ? "ac-compact" : "")}>
      {kinds.map((kind, i) => {
        const Icon = icons[i];
        return (
          <Link key={kind} href={path("studio/" + kind)} className="ac-box">
            <span className="ac-badge">
              <Icon />
            </span>
            <b>{types(t)[kind]}</b>
            {!compact && <p>{desc[i]}</p>}
            <ArrowUpRight />
          </Link>
        );
      })}
    </section>
  );
}
function initial(kind: Kind): DocumentData {
  const web = kind === "web";
  return {
    kind,
    title: "",
    summary: "",
    tech: web
      ? "HTML · CSS · JS"
      : kind === "snippet"
        ? "JavaScript"
        : kind === "component"
          ? "React"
          : "",
    price: 0,
    files: web
      ? [
          {
            name: "index.html",
            code: "<main>\n  <h1>Arab code</h1>\n  <p>Make something yours.</p>\n</main>",
          },
          {
            name: "style.css",
            code: "body { background:#211b19; color:#fff9ee; font: 20px system-ui; display:grid; min-height:90vh; place-items:center }\nh1 { color:#ec9c78 }",
          },
          { name: "main.js", code: "" },
        ]
      : [
          {
            name:
              kind === "component"
                ? "Component.tsx"
                : kind === "post"
                  ? "post.txt"
                  : "main.js",
            code: "",
          },
        ],
  };
}
export function Studio({
  data,
  id,
  run,
}: {
  data: Snapshot;
  id: string;
  run: Run;
}) {
  const { t, path } = useText(),
    router = useRouter();
  const existing = data.works.find((w) => w.id === id);
  const [doc, edit] = useState<DocumentData>(() =>
    existing
      ? {
          title: existing.title,
          summary: existing.summary,
          tech: existing.tech,
          price: existing.price,
          kind: existing.kind,
          files: JSON.parse(data.source!),
        }
      : initial(kinds.find((k) => k === id) || "project"),
  );
  const [ix, select] = useState(0),
    [saving, setSaving] = useState(false),
    [state, set] = useState(""),
    [preview, show] = useState(false);
  const rev = useRef({
    item: existing?.id || "",
    revision: existing?.updated || 0,
  });
  const last = useRef(doc),
    inflight = useRef(false),
    replay = useRef(false);
  const { ask, modal, pending } = useDecision();
  const post = doc.kind === "post",
    product = doc.kind === "product",
    live = !!existing?.live,
    active = doc.files[ix];
  const bytes = new TextEncoder().encode(JSON.stringify(doc.files)).length;
  const bad =
    bytes > maxBytes ||
    doc.files.some(
      (f) =>
        !f.name.trim() || f.name.includes("..") || /^\/|[\\:]/.test(f.name),
    ) ||
    new Set(doc.files.map((f) => f.name.trim())).size !== doc.files.length;
  const canPublish =
    !!doc.title.trim() &&
    !bad &&
    (post || product
      ? !!doc.summary.trim() && (!product || doc.price > 0)
      : doc.files.some((f) => f.code.trim()));
  const dirty = last.current !== doc;
  const status = bad
    ? t("راجع الأسماء أو حجم الملفات", "Check file names and size")
    : saving
      ? t("جارٍ الحفظ…", "Saving…")
      : state === "fail"
        ? t("لم يتم الحفظ", "Not saved")
        : dirty
          ? t("تعديلات غير محفوظة", "Unsaved changes")
          : rev.current.item
            ? t("محفوظ", "Saved")
            : t(
                "أضف عنوانًا لبدء الحفظ التلقائي",
                "Add a title to start autosave",
              );
  async function save(publish: boolean, exit = false) {
    if (inflight.current || !doc.title.trim() || bad || pending.current) return;
    inflight.current = true;
    setSaving(true);
    const result = await run(
      { ...doc, ...rev.current, type: "write", live: publish },
      false,
    );
    if (result?.id && result.updated) {
      last.current = doc;
      rev.current = { item: result.id, revision: result.updated };
      set("ok");
      if (exit) {
        router.replace(path(publish ? "work/" + result.id : "workspace"));
        router.refresh();
      } else if (!existing)
        window.history.replaceState(null, "", path("studio/" + result.id));
    } else set("fail");
    inflight.current = false;
    setSaving(false);
  }
  useEffect(() => {
    if (!dirty) return;
    const stop = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    const link = async (e: MouseEvent) => {
      const anchor = (e.target as Element)?.closest("a");
      if (
        !anchor ||
        !anchor.href ||
        anchor.target === "_blank" ||
        anchor.hasAttribute("download") ||
        replay.current ||
        last.current === doc ||
        e.defaultPrevented ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey ||
        e.button !== 0
      )
        return;
      e.preventDefault();
      e.stopPropagation();
      const destination = anchor.href;
      const leave = await ask({
        kind: "leave",
        title: t("تغادر من غير حفظ؟", "Leave without saving?"),
        description: t(
          "أي تعديلات لسه ما اتحفظتش هتضيع لو غادرت الصفحة.",
          "Unsaved changes will be lost if you leave this page.",
        ),
        action: t("مغادرة", "Leave"),
      });
      if (!leave || !anchor.isConnected || anchor.href !== destination) return;
      replay.current = true;
      try {
        anchor.click();
      } finally {
        replay.current = false;
      }
    };
    window.addEventListener("beforeunload", stop);
    document.addEventListener("click", link, true);
    const timer =
      !modal && !live && !saving && state !== "fail" && doc.title.trim() && !bad
        ? setTimeout(() => save(false), 2200)
        : undefined;
    return () => {
      clearTimeout(timer);
      window.removeEventListener("beforeunload", stop);
      document.removeEventListener("click", link, true);
    };
  }, [doc, dirty, saving, bad, state, !!modal, ask]);
  function patch(p: Partial<DocumentData>) {
    edit((d) => ({ ...d, ...p }));
    set("");
  }
  function update(p: Partial<FileItem>) {
    patch({ files: doc.files.map((f, i) => (i === ix ? { ...f, ...p } : f)) });
  }
  async function upload(files: File[]) {
    if (!files.length) return;
    const error = t(
      "اختر ملفات كود نصية بأسماء مختلفة، حتى ٣٠ ملفًا و٩٦ كيلوبايت.",
      "Choose unique text source files, up to 30 files and 96 KB.",
    );
    const keep = doc.files.filter((f) => f.code || doc.files.length > 1);
    if (
      files.length + keep.length > 30 ||
      files.reduce((n, f) => n + f.size, 0) + bytes > maxBytes ||
      files.some(
        (f) =>
          !/[.](tsx?|jsx?|mjs|html?|css|scss|md|txt|json|py|rb|java|cpp|c|h|php|rs|go|vue|sql|svelte|dart|kt|swift|sh|yaml|yml)$/i.test(
            f.name,
          ),
      ) ||
      new Set([...keep, ...files].map((f) => f.name)).size !==
        keep.length + files.length
    ) {
      await ask({
        kind: "notice",
        title: t("تعذّر إضافة الملفات", "Could not add files"),
        description: error,
        action: t("حسنًا", "OK"),
      });
      return;
    }
    const added = await Promise.all(
      files.map(async (f) => ({ name: f.name, code: await f.text() })),
    );
    if (added.some((f) => f.code.includes("\0"))) {
      await ask({
        kind: "notice",
        title: t("تعذّر إضافة الملفات", "Could not add files"),
        description: error,
        action: t("حسنًا", "OK"),
      });
      return;
    }
    patch({ files: keep.concat(added) });
    select(keep.length);
  }
  async function publish() {
    if (
      await ask({
        kind: "publish",
        title: t("نشر للجميع؟", "Publish publicly?"),
        description: product
          ? t(
              "سيظهر وصف المنتج وسعره باسمك العام.",
              "Your description and price will be public.",
            )
          : t(
              "راجع المحتوى واحذف أي كلمات مرور أو مفاتيح خاصة. سيتمكن الجميع من رؤية المحتوى المنشور.",
              "Remove private keys and passwords. Everyone will be able to view published content.",
            ),
        preview: doc.title,
        action: t("تأكيد النشر", "Confirm publication"),
      })
    )
      await save(true, true);
  }
  async function remove() {
    if (
      (await ask({
        kind: "remove",
        title: t("حذف العمل؟", "Delete work?"),
        description: t(
          "هيتم حذف العمل وكل تعليقاته نهائيًا. مش هتقدر تسترجعهم.",
          "This permanently deletes the work and all its comments.",
        ),
        preview: doc.title,
        action: t("حذف العمل", "Delete work"),
      })) &&
      (await run({ type: "delete", item: rev.current.item }, false))
    ) {
      last.current = doc;
      router.replace(path("workspace"));
      router.refresh();
    }
  }
  return (
    <section className="ac-editor">
      <div className="ac-row">
        <span className="ac-tag">{types(t)[doc.kind]}</span>
        <small role="status">{status}</small>
        {rev.current.item && (
          <button
            className="ac-icon"
            disabled={saving}
            onClick={remove}
            aria-label={t("حذف", "Delete")}
          >
            <Trash2 />
          </button>
        )}
      </div>
      <div className="ac-box ac-stack">
        <label>
          {t("العنوان", "Title")}
          <input
            maxLength={86}
            dir="auto"
            value={doc.title}
            placeholder={t("اسم واضح لعملك", "Name your work")}
            onChange={(e) => patch({ title: e.target.value })}
          />
        </label>
        <label>
          {post ? t("نص المنشور", "Post") : t("الوصف", "Description")}
          <textarea
            dir="auto"
            rows={post ? 9 : 2}
            maxLength={1600}
            value={doc.summary}
            onChange={(e) => patch({ summary: e.target.value })}
          />
        </label>
        {!post && (
          <label>
            {t("التقنيات", "Technologies")}
            <input
              dir="ltr"
              maxLength={36}
              value={doc.tech}
              onChange={(e) => patch({ tech: e.target.value })}
            />
          </label>
        )}
        {product && (
          <label>
            {t("سعر العرض بالدولار الأمريكي", "Listing price in USD")}
            <input
              type="number"
              min="1"
              max="99999"
              value={doc.price || ""}
              onChange={(e) => patch({ price: Number(e.target.value) })}
            />
            <small>
              {t(
                "يظهر العنوان والوصف والسعر فقط. الملفات خاصة والدفع غير متاح حاليًا.",
                "Only the listing is public. Files stay private and checkout is unavailable.",
              )}
            </small>
          </label>
        )}
      </div>
      {!post && (
        <div className="ac-box ac-stack">
          <div className="ac-row ac-wrap">
            <b>{t("الملفات", "Files")}</b>
            <small dir="ltr">{(bytes / 1000).toFixed(1)} / 96 KB</small>
            <label className="ac-soft ac-upload">
              <Upload />
              {t("رفع ملفات", "Import files")}
              <input
                type="file"
                multiple
                onChange={(e) => {
                  upload(Array.from(e.target.files || []));
                  e.target.value = "";
                }}
              />
            </label>
            <button
              className="ac-soft"
              disabled={doc.files.length >= 30}
              onClick={() => {
                patch({
                  files: [
                    ...doc.files,
                    {
                      name: "file-" + (doc.files.length + 1) + ".txt",
                      code: "",
                    },
                  ],
                });
                select(doc.files.length);
                show(false);
              }}
            >
              <Plus />
              {t("ملف", "File")}
            </button>
          </div>
          <div className="ac-chips" dir="ltr">
            {doc.files.map((f, i) => (
              <button
                key={i}
                aria-pressed={i === ix}
                onClick={() => {
                  select(i);
                  show(false);
                }}
              >
                <File />
                {f.name || "…"}
              </button>
            ))}
          </div>
          <div className="ac-row ac-wrap">
            <input
              dir="ltr"
              aria-label={t("اسم الملف", "File name")}
              maxLength={90}
              value={active.name}
              onChange={(e) => update({ name: e.target.value })}
            />
            <button
              className="ac-icon"
              disabled={doc.files.length === 1}
              aria-label={t("حذف الملف", "Delete file")}
              onClick={async () => {
                if (
                  await ask({
                    kind: "remove",
                    title: t("حذف الملف؟", "Delete file?"),
                    description: t(
                      "هيتم حذف الملف ومحتواه من العمل.",
                      "This removes the file and its contents from the work.",
                    ),
                    preview: active.name,
                    action: t("حذف الملف", "Delete file"),
                  })
                ) {
                  patch({ files: doc.files.filter((_, i) => i !== ix) });
                  select(0);
                }
              }}
            >
              <Trash2 />
            </button>
            <DownloadFile file={active} />
          </div>
          <div className={"ac-panes " + (preview ? "split" : "")}>
            <textarea
              className="ac-code"
              aria-label={t("محرر الكود", "Code editor")}
              dir="ltr"
              spellCheck={false}
              autoCorrect="off"
              autoCapitalize="off"
              value={active.code}
              onChange={(e) => update({ code: e.target.value })}
              placeholder="// …"
            />
            {preview && <Preview files={doc.files} />}
          </div>
          {doc.files.some((f) => /\.html?$/i.test(f.name)) && (
            <div className="ac-row ac-wrap">
              <button className="ac-soft" onClick={() => show(!preview)}>
                <Eye />
                {preview
                  ? t("إخفاء المعاينة", "Hide preview")
                  : t("معاينة مباشرة", "Live preview")}
              </button>
              <small>
                {t(
                  "HTML وCSS فقط. لا تُشغّل سكربتات المستخدمين.",
                  "HTML and CSS only. User scripts do not run.",
                )}
              </small>
            </div>
          )}
        </div>
      )}
      <div className="ac-row ac-wrap">
        <button
          className="ac-btn"
          disabled={saving || !canPublish}
          onClick={publish}
        >
          <Send />
          {live ? t("نشر التعديلات", "Publish changes") : t("نشر", "Publish")}
        </button>
        <button
          className="ac-soft"
          disabled={bad || saving || !doc.title.trim()}
          onClick={async () => {
            if (
              !live ||
              (await ask({
                kind: "unpublish",
                title: t("إلغاء النشر؟", "Unpublish work?"),
                description: t(
                  "هنرجّع العمل للمسودات ومحدّش غيرك هيقدر يشوفه.",
                  "This moves the work back to your private drafts.",
                ),
                preview: doc.title,
                action: t("إلغاء النشر", "Unpublish"),
              }))
            )
              save(false, live);
          }}
        >
          {live ? t("إلغاء النشر", "Unpublish") : t("حفظ مسودة", "Save draft")}
        </button>
        <Link href={path("workspace")}>{t("مساحة العمل", "Workspace")}</Link>
      </div>
      {modal}
    </section>
  );
}
export function Detail({
  data,
  id,
  sources,
  run,
}: {
  data: Snapshot;
  id: string;
  sources: string[];
  run: Run;
}) {
  const { en, path, t } = useText(),
    w = data.works.find((w) => w.id === id)!,
    n = demos.indexOf(id);
  const { ask, modal } = useDecision();
  const [msg, M] = useState(""),
    [ix, I] = useState(0),
    [sending, B] = useState(false);
  const [local, setLocal] = useState<Snapshot["comments"]>([]);
  const [failed, restore] = useState<string[]>([]);
  const extra = local.filter(
    (c) => !data.comments.some((old) => old.id === c.id),
  );
  async function comment() {
    const message = msg.trim();
    if (!message || sending) return;
    if (!data.me.handle) {
      await run({ type: "mark" });
      return;
    }
    const temp = "pending-" + crypto.randomUUID();
    const row = {
      id: temp,
      handle: data.me.handle,
      message,
      stamp: Date.now(),
      target: id,
      kind: "comment",
      title: w.title,
    };
    M("");
    B(true);
    setLocal((before) => [row, ...before]);
    const result = await run(
      { type: "mark", kind: "comment", item: id, message, on: true },
      false,
    );
    setLocal((before) =>
      before.flatMap((c) =>
        c.id !== temp
          ? [c]
          : result?.id
            ? [{ ...row, id: result.id, stamp: result.stamp || row.stamp }]
            : [],
      ),
    );
    if (!result?.id) restore((before) => [...before, message]);
    B(false);
  }
  const files: FileItem[] =
    n >= 0
      ? [
          {
            name: ["Dunes.tsx", "Orbit.html", "Timer.tsx", "Palette.tsx"][n],
            code: sources[n],
          },
        ]
      : data.source
        ? JSON.parse(data.source)
        : [];
  const hasPreview = n >= 0 || files.some((f) => /\.html?$/i.test(f.name));
  const [preview, P] = useState(hasPreview);
  return (
    <div className="ac-stack">
      <div className="ac-box ac-stack">
        <div className="ac-row ac-wrap">
          <Link href={path("u/" + w.handle)} dir="ltr">
            <Byline
              person={data.people.find((p) => p.handle === w.handle) || w}
            />
          </Link>
          <small>{w.tech}</small>
          {!!w.mine && (
            <Link className="ac-soft" href={path("studio/" + id)}>
              <Pencil />
              {t("تعديل", "Edit")}
            </Link>
          )}
        </div>
        <h2 dir="auto">{titleOf(w, en)}</h2>
        {w.summary && (
          <p className="ac-copy" dir="auto">
            {w.summary}
          </p>
        )}
        {w.kind === "product" && (
          <div className="ac-row ac-wrap">
            <b dir="ltr">${w.price}</b>
            <LockKeyhole />
            {t(
              "الملفات خاصة. الدفع غير متاح حاليًا.",
              "Private files. Checkout is unavailable.",
            )}
          </div>
        )}
        {!!files.length && w.kind !== "post" && (
          <>
            <div className="ac-chips">
              {hasPreview && (
                <button aria-pressed={preview} onClick={() => P(true)}>
                  <Eye />
                  {t("المعاينة", "Preview")}
                </button>
              )}
              {files.map((f, i) => (
                <button
                  key={i}
                  aria-pressed={!preview && ix === i}
                  onClick={() => {
                    I(i);
                    P(false);
                  }}
                >
                  <CodeXml />
                  {f.name}
                </button>
              ))}
            </div>
            {preview ? (
              n >= 0 ? (
                <div className="ac-show">
                  <Art w={w} sources={sources} interactive />
                </div>
              ) : (
                <Preview files={files} />
              )
            ) : (
              <>
                <pre className="ac-code" dir="ltr">
                  {files[ix].code}
                </pre>
                <div className="ac-row">
                  <Copy value={files[ix].code} />
                  <DownloadFile file={files[ix]} />
                </div>
              </>
            )}
          </>
        )}
        {!!w.live && (
          <div className="ac-row">
            <MarkButton w={w} run={run} like />
            <MarkButton w={w} run={run} />
            <span>
              {w.saves} {t("حفظ", "saves")}
            </span>
          </div>
        )}
      </div>
      {!!w.live && (
        <section className="ac-box ac-stack" id="comments">
          {modal}
          <h2>
            {t("التعليقات", "Comments")} ({w.replies + extra.length})
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void comment();
            }}
            className="ac-row"
          >
            <input
              dir="auto"
              maxLength={800}
              aria-label={t("تعليق", "Comment")}
              placeholder={t("شارك رأيك…", "Write a reply…")}
              value={msg}
              onChange={(e) => M(e.target.value)}
            />
            <button className="ac-btn" disabled={!msg.trim() || sending}>
              {t("تعليق", "Reply")}
            </button>
          </form>
          {failed.map((text, i) => (
            <div className="ac-failed" key={i}>
              <p dir="auto">{text}</p>
              <button
                className="ac-soft"
                onClick={() => {
                  M((m) => (m ? m + "\n" + text : text));
                  restore((old) => old.filter((_, k) => k !== i));
                }}
              >
                {t("تعذّر النشر · استرجع النص", "Not sent · restore text")}
              </button>
            </div>
          ))}
          {[...extra, ...data.comments].map((c) => (
            <div key={c.id}>
              <div className="ac-row">
                <Link dir="ltr" href={path("u/" + c.handle)}>
                  <Byline
                    person={data.people.find((p) => p.handle === c.handle) || c}
                  />
                </Link>
                {c.id.startsWith("pending-") ? (
                  <small role="status">{t("جارٍ الإرسال…", "Sending…")}</small>
                ) : (
                  (!!w.mine || c.handle === data.me.handle) && (
                    <button
                      aria-label={t("حذف التعليق", "Delete reply")}
                      onClick={async () => {
                        if (
                          (await ask({
                            kind: "remove",
                            title: t("حذف التعليق؟", "Delete comment?"),
                            description: t(
                              "هيتم حذف التعليق نهائيًا. مش هتقدر تسترجعه.",
                              "This permanently deletes the comment. You can’t undo this.",
                            ),
                            preview: c.message,
                            action: t("حذف", "Delete"),
                          })) &&
                          (await run({ type: "removeComment", key: c.id }))
                        )
                          setLocal((old) => old.filter((x) => x.id !== c.id));
                      }}
                    >
                      <Trash2 />
                    </button>
                  )
                )}
              </div>
              <p dir="auto">{c.message}</p>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
