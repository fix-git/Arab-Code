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
  Ellipsis,
  Smile,
  X,
} from "lucide-react";
import { Art, Discussion, LikeButton, titleOf, useText } from "./Components";
import { AccountName } from "./AccountName";
import { Avatar } from "./Profile";
import { useDecision } from "../Decision";
import type { Snapshot, Work, CommentRow, CommentPage } from "../../lib/hub";
import type { Run } from "./pages";
import "./comments.css";

type Draft = { text: string; reply?: CommentRow; rootId?: string };
type Branch = {
  rows: CommentRow[];
  more?: boolean;
  busy?: boolean;
  failed?: boolean;
  shown?: boolean;
};
type Branches = Record<string, Branch>;

// Pages are ordered by creation time. Keep newest-first ordering within each
// group and retain local pending replies, reactions and the user's open state.
function mergeReplies(prev: Branches, root: string, page: CommentPage) {
  const next = { ...prev };
  const groups = new Map<string, CommentRow[]>();
  for (const row of page.rows) {
    const key = row.parent!;
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  }
  for (const [key, rows] of groups) {
    const branch = prev[key] ?? { rows: [], shown: true };
    const seen = new Set(branch.rows.map((r) => r.id));
    const added = rows.filter((r) => !seen.has(r.id));
    next[key] = {
      ...branch,
      rows: [...branch.rows, ...added].sort(
        (a, b) => b.stamp - a.stamp || b.id.localeCompare(a.id),
      ),
    };
  }
  next[root] = { ...next[root], busy: page.more };
  return next;
}

// Beyond two indents the UI has a single vertical rail. Walk that part of
// the tree iteratively, so long conversations do not deepen the DOM.
function visibleRows(
  branches: Branches,
  parent: string,
  recipient: string,
  flat: boolean,
) {
  const rows = branches[parent].rows.map((row) => ({ row, parent, recipient }));
  if (!flat) return rows;
  const stack = rows.reverse(),
    out: typeof rows = [];
  while (stack.length) {
    const entry = stack.pop()!;
    out.push(entry);
    const children = branches[entry.row.id]?.rows ?? [];
    for (let i = children.length - 1; i >= 0; i--)
      stack.push({
        row: children[i],
        parent: entry.row.id,
        recipient: entry.row.handle,
      });
  }
  return out;
}

const blank: Draft = { text: "" };

export function CommentHost({
  sources,
  data,
  run,
  workId,
  children,
}: {
  sources?: string[];
  data: Snapshot;
  run: Run;
  workId: string;
  children: ReactNode;
}) {
  const [id, open] = useState(""),
    [counts, setCounts] = useState<Record<string, number>>({});
  const [focus, setFocus] = useState("");
  const drafts = useRef(new Map<string, Draft>());
  const work = data.works.find((w) => w.id === id && w.live);
  useEffect(() => {
    function fromHash() {
      if (!workId) return;
      const match=/^#comment-([a-zA-Z0-9_-]{1,48})$/.exec(location.hash);
      if (location.hash === "#comments" || match) {
        setFocus(match?.[1]??"");
        open(workId);
      }
    }
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [workId]);
  function close() {
    open("");
    setFocus("");
    if (location.hash === "#comments" || location.hash.startsWith("#comment-"))
      history.replaceState(
        history.state,
        "",
        location.pathname + location.search,
      );
  }
  return (
    <Discussion.Provider value={{ open, counts }}>
      {children}
      {work && (focus ? <FocusedComment key={focus} work={work.id} id={focus} close={close}
        full={()=>{history.replaceState(history.state,"",location.pathname+location.search+"#comments");setFocus("");}}/> :
        <Sheet sources={sources}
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

function FocusedComment({work,id,close,full}:{work:string;id:string;close:()=>void;full:()=>void}) {
  const {t,path}=useText();
  const dialog=useRef<HTMLDialogElement>(null);
  const [state,setState]=useState<{rows?:CommentRow[];failed?:boolean}>();
  const target=useRef<HTMLElement>(null);
  useEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    const ctl=new AbortController();
    fetch("/api/hub?"+new URLSearchParams({item:work,focus:id}),{cache:"no-store",signal:ctl.signal})
      .then(async response=>{
        if(response.status===404) return {rows:[]};
        if(!response.ok) throw Error();
        return (await response.json()) as {rows:CommentRow[]};
      })
      .then(result=>{if(!ctl.signal.aborted) setState(result);})
      .catch(()=>{if(!ctl.signal.aborted) setState({failed:true});});
    return()=>{ctl.abort();el.close();};
  },[id,work]);
  useEffect(()=>{if(state?.rows?.length) target.current?.focus({preventScroll:false});},[state]);
  return <dialog className="ac-comment-focus" ref={dialog} onCancel={event=>{event.preventDefault();close();}}
    aria-labelledby="ac-focus-title" onClick={event=>{if(event.target===event.currentTarget) close();}}>
    <section>
      <header>
        <h2 id="ac-focus-title">{t("التعليق المحدد","Selected comment")}</h2>
        <button type="button" className="ac-soft" aria-label={t("إغلاق","Close")} onClick={close}><X aria-hidden /></button>
      </header>
      <div className="ac-comment-focus-body">
        {!state?<ThreadSkeleton rows={2}/>:state.failed?<p role="alert">{t("تعذّر تحميل التعليق.","Could not load the comment.")}</p>:
          state.rows?.length?state.rows.map(row=><article key={row.id} ref={row.id===id?target:undefined}
            tabIndex={row.id===id?-1:undefined} data-selected={row.id===id?true:undefined}>
            <Link href={path("u/"+row.handle)} onClick={close}>{row.displayName?<AccountName name={row.displayName} verification={row.verification}/>:<bdi>@{row.handle}</bdi>}</Link>
            <p dir="auto">{row.message}</p>
          </article>):<p role="status">{t("التعليق ده مش موجود دلوقتي.","This comment is no longer available.")}</p>}
      </div>
      <button type="button" className="ac-soft" onClick={full}>{t("عرض كل التعليقات","Show all comments")}</button>
    </section>
  </dialog>;
}

function ThreadSkeleton({ rows }: { rows: number }) {
  const { t } = useText();
  return (
    <div
      className="cm-skeleton"
      role="status"
      aria-label={t("تحميل التعليقات", "Loading comments")}
    >
      {Array.from({ length: rows }, (_, i) => (
        <div className="cm-placeholder" key={i} aria-hidden="true">
          <i />
          <div>
            <i />
            <i />
            {i % 3 === 0 && <i />}
            <i />
          </div>
          <Heart />
        </div>
      ))}
    </div>
  );
}

function Sheet({
  sources,
  work,
  me,
  run,
  close: finish,
  count,
  update,
  initial,
  saveDraft,
}: {
  sources?: string[];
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
  const [picker, showPicker] = useState(false);
  const [branches, setBranches] = useState<Branches>({});
  const [hearts, setHearts] = useState(new Set<string>());
  const requests = useRef(new Map<string, AbortController>());
  const restore = useRef<() => void>(()=>{});
  const drag = useRef<{start:number;height:number}|null>(null);
  const closing = useRef(false);
  function close(){
    const el=ref.current;
    if(!el || closing.current)return;
    closing.current=true;
    restore.current();
    if(matchMedia("(prefers-reduced-motion:reduce)").matches){finish();return}
    el.removeAttribute("data-drag");
    const panel=el.querySelector<HTMLElement>(".cm-panel")!;
    el.setAttribute("data-exit","");
    panel.animate([{transform:"translateY(0)"},{transform:"translateY(105%)"}],{duration:230,easing:"ease-in",fill:"forwards"}).finished.then(()=>{if(el.isConnected)finish()}).catch(()=>{});
  }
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
      let cursor = after;
      while (!controller.signal.aborted) {
        const res = await fetch(
          "/api/hub?" +
            new URLSearchParams({
              item: work.id,
              parent,
              after: cursor,
              tree: "1",
            }),
          { cache: "no-store", signal: controller.signal },
        );
        if (!res.ok) throw Error();
        const page: CommentPage = await res.json();
        if (controller.signal.aborted) return;
        if (parent) {
          if (page.rows.some((r) => !r.parent)) throw Error();
          setBranches((prev) => mergeReplies(prev, parent, page));
          if (!page.more) break;
          const last = page.rows.at(-1)?.id;
          if (!last || last === cursor) throw Error();
          cursor = last;
          continue;
        }
        if (generation === stamp.current && !sending) update(page.total);
        change("", (b) => {
          const previous = reset ? [] : b.rows;
          const ids = new Set(previous.map((r) => r.id));
          return {
            ...b,
            busy: false,
            more: page.more,
            rows: [...previous, ...page.rows.filter((r) => !ids.has(r.id))],
          };
        });
        break;
      }
    } catch {
      if (!controller.signal.aborted)
        change(parent, (b) => ({ ...b, busy: false, failed: true }));
    } finally {
      if (queue.get(parent) === controller) queue.delete(parent);
    }
  }
  useLayoutEffect(() => {
    const el = ref.current!;
    const target = document.activeElement?.closest<HTMLElement>("[data-discussion]") ?? document.querySelector<HTMLElement>('[data-discussion="'+CSS.escape(work.id)+'"]');
    const post=target?.closest<HTMLElement>(".tl-post,.tl-detail,.ac-card");
    const stage=el.querySelector<HTMLElement>(".cm-stage")!;
    let cleanup=()=>{};
    if(post && typeof post.showPopover==="function" && matchMedia("(max-width:640px)").matches){
      const rect=post.getBoundingClientRect(), spacer=document.createElement("div");
      spacer.style.cssText="height:"+rect.height+"px;pointer-events:none;overflow-anchor:none";
      post.before(spacer);
      const previous=post.style.cssText, scroll=window.scrollY;
      post.setAttribute("popover","manual");
      post.classList.add("cm-lift");
      post.style.setProperty("--post-width",rect.width+"px");
      post.style.setProperty("--post-left",rect.left+"px");
      post.style.setProperty("--post-top",rect.top+"px");
      post.showPopover();
      el.setAttribute("data-lift","");
      const fitPost=()=>{
        if(closing.current)return;
        const room=stage.clientHeight;
        const scale=Math.max(.01,Math.min(1,(room-12)/Math.min(post.offsetHeight,innerHeight*.68)));
        const top=Math.max(4,(room-post.offsetHeight*scale)/2);
        post.style.transform="translateY("+(top-rect.top)+"px) scale("+scale+")";
        post.style.clipPath="inset(0 0 "+Math.max(0,post.offsetHeight-(room-top)/scale)+"px 0)";
      };
      const watch=new ResizeObserver(fitPost);
      watch.observe(stage);watch.observe(post);
      post.getBoundingClientRect();
      restore.current=()=>{
        watch.disconnect();
        post.classList.add("cm-return");
        post.style.transform="none";
        post.style.clipPath="inset(0)";
      };
      cleanup=()=>{
        watch.disconnect();
        if(post.matches(":popover-open"))post.hidePopover();
        post.removeAttribute("popover");
        post.classList.remove("cm-lift","cm-return");
        post.style.cssText=previous;
        spacer.remove();
        el.removeAttribute("data-lift");
        window.scrollTo({top:scroll,behavior:"instant"});
      };
    }
    el.showModal();
    const viewport = window.visualViewport;
    let frame = 0;
    function fit() {
      const height = viewport?.height ?? innerHeight;
      const bottom = Math.max(
        0,
        document.documentElement.clientHeight -
          height -
          (viewport?.offsetTop ?? 0),
      );
      el.toggleAttribute("data-compact", height < 425);
      el.toggleAttribute(
        "data-keyboard",
        bottom > 90 ||
          (document.activeElement === field.current && height < 570),
      );
      el.style.setProperty("--view", height + "px");
      el.style.setProperty("--keyboard", bottom + "px");
    }
    function sync() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(fit);
    }
    fit();
    window.addEventListener("resize", sync);
    viewport?.addEventListener("resize", sync);
    viewport?.addEventListener("scroll", sync);
    void load("");
    return () => {
      for (const req of requests.current.values()) req.abort();
      requests.current.clear();
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", sync);
      viewport?.removeEventListener("resize", sync);
      viewport?.removeEventListener("scroll", sync);
      el.close();
      cleanup();
    };
  }, []);
  useLayoutEffect(() => {
    const input = field.current;
    if (input) {
      input.style.height = "auto";
      input.style.height = input.scrollHeight + "px";
    }
  }, [draft.text]);
  function focusReply(row?: CommentRow, rootId?: string) {
    edit({ ...draft, reply: row, rootId });
    showPicker(false);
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
      verification: me.verification,
      avatar: me.avatar,
      stamp: Date.now(),
      message,
      replies: 0,
      hearts: 0,
      liked: 0,
    };
    stamp.current++;
    const rootId = draft.rootId ?? parent;
    if (rootId) {
      if (!branches[rootId] && (rootId !== parent || draft.reply?.replies))
        void load(rootId);
      else change(rootId, (b) => ({ ...b, shown: true }));
    }
    fail("");
    send(true);
    showPicker(false);
    edit(blank);
    update(count + 1);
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
        res?.error === "comments_restricted"
          ? t("صاحب المنشور محدد مين يقدر يعلّق. احتفظنا بنصّك.", "The author restricts who can comment. Your draft is still here.")
          : t(
          "تعذّر النشر. احتفظنا بنصّك، حاول تاني.",
          "Couldn’t post. Your draft is here. Try again.",
        ),
      );
      return;
    }
    if (res.pending) {
      change(parent, (b) => ({ ...b, rows: b.rows.filter((r) => r.id !== temp) }));
      update(count);
      fail(t("اترسل تعليقك للمراجعة، ولسه مش ظاهر للناس.", "Your comment was sent for review and is not public yet."));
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
    if (rootId) patch("", rootId, (r) => ({ ...r, replies: r.replies + 1 }));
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
  async function remove(row: CommentRow, root: boolean) {
    const replies = root ? row.replies : 0;
    const description =
      replies > 0
        ? t(
            `هيتحذف التعليق وكل الردود التابعة له، بما فيها ردود الآخرين. عدد الردود ${replies.toLocaleString("ar-EG")}. مش هتقدر ترجعها.`,
            `This permanently deletes the comment and ${replies.toLocaleString("en")} ${replies === 1 ? "reply" : "replies"}, including replies from others. This can’t be undone.`,
          )
        : root
          ? t(
              "هيتحذف التعليق نهائيًا. مش هتقدر ترجعه.",
              "This permanently deletes the comment. This can’t be undone.",
            )
          : t(
              "هيتحذف الرد ده بس. الردود عليه هتفضل موجودة.",
              "Only this reply will be deleted permanently. Replies to it will remain.",
            );
    if (
      !(await ask({
        kind: "remove",
        title: replies
          ? t("حذف التعليق وكل ردوده؟", "Delete comment and replies?")
          : root
            ? t("حذف التعليق؟", "Delete comment?")
            : t("حذف الرد؟", "Delete reply?"),
        description,
        preview: row.message,
        action: replies ? t("حذف الكل", "Delete all") : t("حذف", "Delete"),
      }))
    )
      return;
    send(true);
    fail("");
    const result = await run(
      {
        type: "removeComment",
        key: row.id,
        item: work.id,
        ...(root ? { expectedReplies: replies } : {}),
      },
      false,
    );
    send(false);
    if (!result) {
      fail(
        t(
          "تعذّر الحذف. راجع التعليق وعدد الردود وحاول تاني.",
          "Couldn’t delete. Review the comment and reply count before retrying.",
        ),
      );
    } else {
      if (draft.reply?.id === row.id || draft.rootId === row.id)
        edit({ text: draft.text });
      update(Math.max(0, count - replies - 1));
    }
    stamp.current++;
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
  function thread(
    parent = "",
    depth = 0,
    recipient = "",
    rootId = "",
  ): ReactNode {
    const b = branches[parent];
    if (!b) return <ThreadSkeleton rows={parent ? 1 : 4} />;
    return (
      <>
        {visibleRows(branches, parent, recipient, depth >= 3).map(
          ({ row, parent, recipient }) => {
            const pending = row.id.startsWith("pending-");
            const nested = branches[row.id];
            const expanded = depth < 3 && nested?.shown;
            const author = row.handle === work.handle;
            const profile = path("u/" + row.handle);
            const displayName = row.displayName?.trim();
            return (
              <div
                key={row.id}
                className={"cm-entry" + (depth > 0 ? " cm-child" : "")}
              >
                <article
                  className="cm-line"
                  data-branch={expanded && depth < 2 ? true : undefined}
                  id={row.id}
                >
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
                        {displayName ? (
                          <AccountName name={displayName} verification={row.verification} />
                        ) : (
                          <bdi dir="ltr">@{row.handle}</bdi>
                        )}
                      </Link>
                      {author && <span className="cm-creator-chip">{t("صاحب المنشور", "Creator")}</span>}
                    </div>
                    <p className="ac-reply-text" dir="auto">
                      {depth > 1 && (
                        <>
                          <bdi dir="ltr">@{recipient}</bdi>{" "}
                        </>
                      )}
                      {row.message}
                    </p>
                    <div className="cm-actions">
                      <time dateTime={new Date(row.stamp).toISOString()}>
                        {pending
                          ? t("جارٍ الإرسال…", "Sending…")
                          : age(row.stamp)}
                      </time>
                      {!pending && me.handle && (
                        <button
                          disabled={sending}
                          onClick={() => focusReply(row, rootId || row.id)}
                        >
                          {t("رد", "Reply")}
                        </button>
                      )}
                      {!pending &&
                        (!!work.mine || row.handle === me.handle) && (
                          <button
                            disabled={sending}
                            className="cm-delete"
                            onClick={() => remove(row, depth === 0)}
                            aria-label={t("حذف التعليق", "Delete comment")}
                          >
                            <Ellipsis />
                          </button>
                        )}
                    </div>
                    {depth === 0 && (row.replies > 0 || nested?.rows.length) ? (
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
                  <div className="cm-vote">
                    {me.handle ? (
                      <LikeButton
                        disabled={pending}
                        liked={!!row.liked}
                        count={row.hearts}
                        onLike={() => like(row, parent)}
                      />
                    ) : (
                      <span>
                        <Heart />
                        {row.hearts}
                      </span>
                    )}
                  </div>
                </article>
                {expanded && (
                  <div className={depth < 2 ? "cm-nest" : "cm-level"}>
                    {thread(row.id, depth + 1, row.handle, rootId || row.id)}
                  </div>
                )}
              </div>
            );
          },
        )}
        {b.busy ? (
          <ThreadSkeleton rows={b.rows.length ? 1 : parent ? 2 : 4} />
        ) : (
          (b.failed || b.more) && (
            <button
              className="cm-more"
              onClick={() => load(parent, parent ? "" : b.rows.at(-1)?.id)}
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
      <div className="cm-stage" onClick={close}>
        <div className="cm-context" onClick={e=>e.stopPropagation()}>
          {work.kind!=="post"&&sources?<Art w={work} sources={sources}/>:
           <><strong dir="auto">{titleOf(work,en)}</strong>
           <div dir="auto">{work.summary.replace(/\n{3,}/g,"\n\n").replace(/^#+\s*|\*\*/gm,"")}</div></>}
        </div>
      </div>
      <div className="cm-panel">
        <header
          className="cm-head"
          onPointerDown={e=>{
            const el=ref.current!;
            if(!e.isPrimary||e.button!==0||(e.target as Element).closest("button")||closing.current)return;
            drag.current={start:e.clientY,height:e.currentTarget.parentElement!.getBoundingClientRect().height};
            el.setAttribute("data-drag","");
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={e=>{
            const d=drag.current,el=ref.current;
            if(!d||!el||!matchMedia("(max-width:640px)").matches)return;
            const delta=e.clientY-d.start;
            el.style.setProperty("--sheet-height",Math.max(160,Math.min(el.clientHeight*.9,d.height-delta))+"px");
          }}
          onPointerCancel={()=>{
            drag.current=null;
            ref.current?.removeAttribute("data-drag");
            ref.current?.style.removeProperty("--sheet-height");
          }}
          onPointerUp={e=>{
            const d=drag.current,el=ref.current;
            if(!d||!el)return;
            drag.current=null;
            el.removeAttribute("data-drag");
            const delta=e.clientY-d.start;
            if(delta>70&&d.height<=el.clientHeight*.76){close();return}
            if(delta>65&&!matchMedia("(max-width:640px)").matches){close();return}
            if(Math.abs(delta)>30)el.style.setProperty("--sheet-height",delta<0?"88%":"67%");
            else el.style.setProperty("--sheet-height",d.height+"px");
          }}
        >
          <div className="cm-handle" />
          <h2 id="discussion-title" title={titleOf(work, en)}>
            <bdi>{count.toLocaleString(en ? "en" : "ar-EG")}</bdi>{" "}
            {t(
              count >= 3 && count <= 10 ? "تعليقات" : "تعليق",
              count === 1 ? "comment" : "comments",
            )}
          </h2>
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
              <div className="cm-emoji" data-open={picker}>
                {(picker
                  ? [
                      "🤣",
                      "😅",
                      "😊",
                      "😎",
                      "🤩",
                      "🥹",
                      "🤝",
                      "💯",
                      "🚀",
                      "🎉",
                      "💡",
                      "🤯",
                      "🙏",
                      "👀",
                      "✨",
                      "💪",
                    ]
                  : ["🧡", "😂", "🔥", "👏", "😍", "🤔", "🙌", "👍"]
                ).map((icon) => (
                  <button
                    key={icon}
                    type="button"
                    disabled={sending}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => emoji(icon)}
                  >
                    {icon}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void post();
                }}
              >
                <Avatar person={me} />
                <div className="cm-compose">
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
                    type="button"
                    className="cm-smile"
                    aria-label={t("رموز تعبيرية", "Emoji")}
                    aria-expanded={picker}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => showPicker(!picker)}
                  >
                    <Smile />
                  </button>
                  {draft.text.trim() && (
                    <button
                      type="submit"
                      className="cm-send"
                      aria-label={t("إرسال", "Send")}
                      disabled={sending || !draft.text.trim()}
                    >
                      <ArrowUp />
                    </button>
                  )}
                </div>
              </form>
            </>
          )}
        </footer>
      </div>
      {modal}
    </dialog>
  );
}
