import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  ArrowUp,
  ChevronDown,
  ChevronUp,
  Heart,
  MessageCircle,
  Trash2,
  X,
} from "lucide-react";
import { Discussion, titleOf, useText } from "./Components";
import { Avatar } from "./Profile";
import { useDecision } from "../Decision";
import type { Snapshot, Work, CommentRow, CommentPage } from "../../lib/hub";
import type { Run } from "./pages";
import "./comments.css";

type Draft = { text: string; reply?: CommentRow };
type Branch = {
  rows: CommentRow[];
  more?: boolean;
  busy?: boolean;
  failed?: boolean;
  shown?: boolean;
};
const blank: Draft = { text: "" };

export function CommentHost({
  data,
  run,
  workId,
  children,
}: {
  data: Snapshot;
  run: Run;
  workId: string;
  children: ReactNode;
}) {
  const [id, open] = useState(""),
    [counts, setCounts] = useState<Record<string, number>>({});
  const drafts = useRef(new Map<string, Draft>());
  const work = data.works.find((w) => w.id === id && w.live);
  useEffect(() => {
    function fromHash() {
      if (workId && location.hash === "#comments") open(workId);
    }
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [workId]);
  function close() {
    open("");
    if (location.hash === "#comments")
      history.replaceState(
        history.state,
        "",
        location.pathname + location.search,
      );
  }
  return (
    <Discussion.Provider value={{ open, counts }}>
      {children}
      {work && (
        <Sheet
          key={work.id}
          work={work}
          me={data.me}
          run={run}
          close={close}
          count={counts[id] ?? work.replies}
          update={(n) => setCounts((prev) => ({ ...prev, [id]: n }))}
          initial={drafts.current.get(id) ?? blank}
          saveDraft={(d) => drafts.current.set(id, d)}
        />
      )}
    </Discussion.Provider>
  );
}

function Sheet({
  work,
  me,
  run,
  close,
  count,
  update,
  initial,
  saveDraft,
}: {
  work: Work;
  me: Snapshot["me"];
  run: Run;
  close: () => void;
  count: number;
  update: (n: number) => void;
  initial: Draft;
  saveDraft: (d: Draft) => void;
}) {
  const { t, en, path } = useText();
  const { ask, modal } = useDecision();
  const ref = useRef<HTMLDialogElement>(null),
    field = useRef<HTMLTextAreaElement>(null),
    list = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState(initial),
    [sending, send] = useState(false),
    [error, fail] = useState("");
  const [branches, setBranches] = useState<Record<string, Branch>>({});
  const [hearts, setHearts] = useState(new Set<string>());
  const requests = useRef(new Map<string, AbortController>());
  const drag = useRef<number | null>(null);
  const stamp = useRef(0);
  function edit(d: Draft) {
    setDraft(d);
    saveDraft(d);
  }
  function change(parent: string, f: (b: Branch) => Branch) {
    setBranches((prev) => ({
      ...prev,
      [parent]: f(prev[parent] ?? { rows: [] }),
    }));
  }
  function patch(parent: string, id: string, f: (r: CommentRow) => CommentRow) {
    change(parent, (b) => ({
      ...b,
      rows: b.rows.map((r) => (r.id === id ? f(r) : r)),
    }));
  }
  async function load(parent: string, after = "", reset = false) {
    const queue = requests.current;
    if (queue.has(parent) && !reset) return;
    queue.get(parent)?.abort();
    const controller = new AbortController();
    queue.set(parent, controller);
    const generation = stamp.current;
    change(parent, (b) => ({ ...b, shown: true, busy: true, failed: false }));
    try {
      const res = await fetch(
        "/api/hub?" + new URLSearchParams({ item: work.id, parent, after }),
        { cache: "no-store", signal: controller.signal },
      );
      if (!res.ok) throw Error();
      const page: CommentPage = await res.json();
      if (controller.signal.aborted) return;
      if (!parent && generation === stamp.current && !sending)
        update(page.total);
      change(parent, (b) => {
        const previous = reset ? [] : b.rows;
        const ids = new Set(previous.map((r) => r.id));
        return {
          ...b,
          busy: false,
          more: page.more,
          rows: [...previous, ...page.rows.filter((r) => !ids.has(r.id))],
        };
      });
    } catch {
      if (!controller.signal.aborted)
        change(parent, (b) => ({ ...b, busy: false, failed: true }));
    } finally {
      if (queue.get(parent) === controller) queue.delete(parent);
    }
  }
  useLayoutEffect(() => {
    const el = ref.current!;
    el.showModal();
    const viewport = window.visualViewport;
    function fit() {
      el.toggleAttribute(
        "data-compact",
        (viewport?.height ?? innerHeight) < 410,
      );
      el.style.setProperty("--view", (viewport?.height ?? innerHeight) + "px");
      el.style.setProperty("--offset", (viewport?.offsetTop ?? 0) + "px");
    }
    fit();
    viewport?.addEventListener("resize", fit);
    viewport?.addEventListener("scroll", fit);
    void load("");
    return () => {
      for (const req of requests.current.values()) req.abort();
      requests.current.clear();
      viewport?.removeEventListener("resize", fit);
      viewport?.removeEventListener("scroll", fit);
      el.close();
    };
  }, []);
  useLayoutEffect(() => {
    const input = field.current;
    if (input) {
      input.style.height = "auto";
      input.style.height = input.scrollHeight + "px";
    }
  }, [draft.text]);
  function focusReply(row?: CommentRow) {
    edit({ ...draft, reply: row });
    fail("");
    field.current?.focus({ preventScroll: true });
  }
  function emoji(icon: string) {
    const input = field.current;
    if (!input) return;
    const start = input.selectionStart,
      end = input.selectionEnd;
    const text = draft.text.slice(0, start) + icon + draft.text.slice(end);
    if (text.length > 800) return;
    edit({ ...draft, text });
    input.focus({ preventScroll: true });
    requestAnimationFrame(() =>
      input.setSelectionRange(start + icon.length, start + icon.length),
    );
  }
  async function post() {
    const message = draft.text.trim();
    if (!message || sending) return;
    const parent = draft.reply?.id ?? "";
    const temp = "pending-" + crypto.randomUUID();
    const row: CommentRow = {
      id: temp,
      handle: me.handle,
      displayName: me.displayName,
      avatar: me.avatar,
      stamp: Date.now(),
      message,
      replies: 0,
      hearts: 0,
      liked: 0,
    };
    stamp.current++;
    // A reply may be composed after collapsing its parent thread.
    if (parent) {
      setBranches((prev) => {
        const next = { ...prev };
        let child = parent;
        while (child) {
          const key = Object.keys(prev).find((k) =>
            prev[k].rows.some((r) => r.id === child),
          );
          if (!key) break;
          next[key] = { ...prev[key], shown: true };
          child = key;
        }
        return next;
      });
    }
    fail("");
    send(true);
    edit(blank);
    update(count + 1);
    if (parent && !branches[parent] && draft.reply?.replies) void load(parent);
    change(parent, (b) => ({ ...b, shown: true, rows: [row, ...b.rows] }));
    requestAnimationFrame(() => {
      if (!parent) list.current?.scrollTo({ top: 0 });
      else document.getElementById(temp)?.scrollIntoView({ block: "nearest" });
    });
    const res = await run(
      {
        type: "mark",
        kind: "comment",
        on: true,
        item: work.id,
        parent,
        message,
      },
      false,
    );
    stamp.current++;
    send(false);
    if (!res?.id) {
      change(parent, (b) => ({
        ...b,
        rows: b.rows.filter((r) => r.id !== temp),
      }));
      update(count);
      edit(draft);
      fail(
        t(
          "تعذّر النشر. احتفظنا بنصّك، حاول تاني.",
          "Couldn’t post. Your draft is here. Try again.",
        ),
      );
      return;
    }
    const saved = { ...row, id: res.id, stamp: res.stamp ?? row.stamp };
    change(parent, (b) => ({
      ...b,
      rows: [
        saved,
        ...b.rows.filter((r) => r.id !== temp && r.id !== saved.id),
      ],
    }));
    if (parent)
      setBranches((prev) =>
        Object.fromEntries(
          Object.entries(prev).map(([k, b]) => [
            k,
            {
              ...b,
              rows: b.rows.map((r) =>
                r.id === parent ? { ...r, replies: r.replies + 1 } : r,
              ),
            },
          ]),
        ),
      );
  }
  async function like(row: CommentRow, parent: string) {
    if (hearts.has(row.id)) return;
    const on = !row.liked;
    setHearts((prev) => new Set(prev).add(row.id));
    patch(parent, row.id, (r) => ({
      ...r,
      liked: +on,
      hearts: r.hearts + (on ? 1 : -1),
    }));
    const ok = await run(
      { type: "heart", key: row.id, item: work.id, on },
      false,
    );
    if (!ok) {
      patch(parent, row.id, (r) => ({
        ...r,
        liked: row.liked,
        hearts: row.hearts,
      }));
      fail(t("تعذّر حفظ الإعجاب.", "Couldn’t save like."));
    }
    setHearts((prev) => {
      const next = new Set(prev);
      next.delete(row.id);
      return next;
    });
  }
  async function remove(row: CommentRow) {
    if (
      !(await ask({
        kind: "remove",
        title: t("حذف التعليق؟", "Delete comment?"),
        description: t(
          "هيتحذف تعليق واحد نهائيًا، والردود عليه هتفضل موجودة.",
          "Only this comment will be deleted permanently. Replies will remain.",
        ),
        preview: row.message,
        action: t("حذف", "Delete"),
      }))
    )
      return;
    const result = await run({ type: "removeComment", key: row.id }, false);
    if (!result) {
      fail(t("تعذّر حذف التعليق.", "Couldn’t delete comment."));
      return;
    }
    if (draft.reply?.id === row.id) edit({ text: draft.text });
    stamp.current++;
    update(Math.max(0, count - 1));
    for (const req of requests.current.values()) req.abort();
    requests.current.clear();
    setBranches({});
    void load("", "", true);
  }
  function age(time: number) {
    const sec = Math.max(0, (Date.now() - time) / 1000);
    if (sec < 60) return t("الآن", "now");
    const mins = Math.floor(sec / 60);
    if (mins < 60) return mins + t(" د", "m");
    if (mins < 1440) return Math.floor(mins / 60) + t(" س", "h");
    return new Date(time).toLocaleDateString(en ? "en" : "ar-EG", {
      day: "numeric",
      month: "short",
    });
  }
  function thread(parent = "", depth = 0, recipient = ""): ReactNode {
    const b = branches[parent];
    if (!b) return null;
    return (
      <>
        {b.rows.map((row) => {
          const pending = row.id.startsWith("pending-");
          const nested = branches[row.id];
          const expanded = nested?.shown;
          const author = row.handle === work.handle;
          const profile = path("u/" + row.handle);
          const label = row.liked
            ? t("إلغاء الإعجاب", "Unlike")
            : t("إعجاب", "Like");
          return (
            <div
              key={row.id}
              className={"cm-entry" + (depth > 0 ? " cm-child" : "")}
            >
              <article className="cm-line" id={row.id}>
                <Link
                  className="cm-face"
                  aria-label={"@" + row.handle}
                  href={profile}
                  onClick={close}
                >
                  <Avatar person={row} />
                </Link>
                <div className="cm-body">
                  <div className="cm-author">
                    <Link href={profile} onClick={close}>
                      <bdi>{row.displayName || "@" + row.handle}</bdi>
                    </Link>
                    {author && <span>{t("صاحب المنشور", "Creator")}</span>}
                  </div>
                  <div className="cm-message" dir="auto">
                    {depth > 1 && <bdi dir="ltr">@{recipient} </bdi>}
                    {row.message}
                  </div>
                  <div className="cm-actions">
                    <time dateTime={new Date(row.stamp).toISOString()}>
                      {pending ? t("جارٍ الإرسال…", "Sending…") : age(row.stamp)}
                    </time>
                    {!pending && me.handle && (
                      <button
                        disabled={sending}
                        onClick={() => focusReply(row)}
                      >
                        {t("رد", "Reply")}
                      </button>
                    )}
                    {!pending && (!!work.mine || row.handle === me.handle) && (
                      <button
                        disabled={sending}
                        className="cm-delete"
                        onClick={() => remove(row)}
                        aria-label={t("حذف التعليق", "Delete comment")}
                      >
                        <Trash2 />
                      </button>
                    )}
                  </div>
                  {row.replies > 0 || nested?.rows.length ? (
                    <button
                      className="cm-toggle"
                      aria-expanded={!!expanded}
                      onClick={() => {
                        if (nested)
                          change(row.id, (old) => ({
                            ...old,
                            shown: !old.shown,
                          }));
                        else void load(row.id);
                      }}
                    >
                      {expanded
                        ? t("إخفاء الردود", "Hide replies")
                        : t("عرض الردود", "View replies") +
                          " (" +
                          row.replies +
                          ")"}
                      {expanded ? <ChevronUp /> : <ChevronDown />}
                    </button>
                  ) : null}
                </div>
                {me.handle ? (
                  <button
                    disabled={pending}
                    className="cm-love"
                    aria-label={label}
                    aria-pressed={!!row.liked}
                    onClick={() => like(row, parent)}
                  >
                    <Heart />
                    {row.hearts || null}
                  </button>
                ) : (
                  <span className="cm-love">
                    <Heart />
                    {row.hearts || null}
                  </span>
                )}
              </article>
              {expanded && (
                <div className={depth < 2 ? "cm-nest" : "cm-level"}>
                  {thread(row.id, depth + 1, row.handle)}
                </div>
              )}
            </div>
          );
        })}
        {b.busy ? (
          <div className="cm-loading" role="status">
            {t("جارٍ التحميل…", "Loading…")}
          </div>
        ) : (
          (b.failed || b.more) && (
            <button
              className="cm-more"
              onClick={() => load(parent, b.rows.at(-1)?.id)}
            >
              {b.failed
                ? t("تعذّر التحميل، أعد المحاولة", "Couldn’t load. Retry")
                : t("عرض المزيد", "Load more")}
            </button>
          )
        )}
      </>
    );
  }
  const root = branches[""];
  return (
    <dialog
      ref={ref}
      aria-labelledby="discussion-title"
      className="ac-discussion"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div className="cm-panel">
        <header
          className="cm-head"
          onPointerDown={(e) => {
            if (e.pointerType === "touch") {
              drag.current = e.clientY;
              e.currentTarget.setPointerCapture(e.pointerId);
            }
          }}
          onPointerCancel={() => (drag.current = null)}
          onPointerUp={(e) => {
            if (drag.current !== null && e.clientY - drag.current > 65) close();
            drag.current = null;
          }}
        >
          <div className="cm-handle" />
          <h2 id="discussion-title">
            {t("التعليقات", "Comments")} <span>{count}</span>
          </h2>
          <div className="cm-subject" dir="auto">
            {titleOf(work, en)}
          </div>
          <button
            type="button"
            className="cm-close"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={close}
            aria-label={t("إغلاق", "Close")}
          >
            <X />
          </button>
        </header>
        <div ref={list} className="cm-list">
          {root && !root.rows.length && !root.busy && !root.failed ? (
            <div className="cm-empty">
              <MessageCircle />
              <strong>{t("لسه مفيش تعليقات", "No comments yet")}</strong>
              <span>
                {t("ابدأ النقاش وشارك رأيك.", "Start the conversation.")}
              </span>
            </div>
          ) : (
            thread()
          )}
        </div>
        <footer className="cm-foot">
          {error && (
            <div role="alert" className="cm-error">
              {error}
              <button
                onClick={() => fail("")}
                aria-label={t("إغلاق", "Dismiss")}
              >
                <X />
              </button>
            </div>
          )}
          {!me.handle ? (
            <Link className="ac-btn" href={path("login")}>
              {t("سجّل الدخول للتعليق", "Sign in to comment")}
            </Link>
          ) : (
            <>
              {draft.reply && (
                <div className="cm-target">
                  <div>
                    <strong>
                      {t("رد على", "Replying to")}{" "}
                      <bdi dir="ltr">@{draft.reply.handle}</bdi>
                    </strong>
                    <div dir="auto">{draft.reply.message}</div>
                  </div>
                  <button
                    aria-label={t("إلغاء الرد", "Cancel reply")}
                    onClick={() => focusReply()}
                  >
                    <X />
                  </button>
                </div>
              )}
              <div className="cm-emoji">
                {["❤️", "😂", "🔥", "👏", "😍", "🤔", "🙌", "👍"].map(
                  (icon) => (
                    <button
                      key={icon}
                      type="button"
                      disabled={sending}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => emoji(icon)}
                    >
                      {icon}
                    </button>
                  ),
                )}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void post();
                }}
              >
                <Avatar person={me} />
                <textarea
                  rows={1}
                  maxLength={800}
                  dir="auto"
                  ref={field}
                  readOnly={sending}
                  aria-label={t("تعليق", "Comment")}
                  placeholder={
                    draft.reply
                      ? t("اكتب ردّك…", "Write a reply…")
                      : t("أضف تعليقًا…", "Add a comment…")
                  }
                  value={draft.text}
                  onChange={(e) => edit({ ...draft, text: e.target.value })}
                  onKeyDown={(e) => {
                    if (
                      e.key === "Enter" &&
                      !e.shiftKey &&
                      !e.nativeEvent.isComposing
                    ) {
                      e.preventDefault();
                      void post();
                    }
                  }}
                />
                <button
                  type="submit"
                  className="cm-send"
                  aria-label={t("إرسال", "Send")}
                  disabled={sending || !draft.text.trim()}
                >
                  <ArrowUp />
                </button>
              </form>
            </>
          )}
        </footer>
      </div>
      {modal}
    </dialog>
  );
}
