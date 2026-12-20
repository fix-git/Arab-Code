"use client";
import { withStatus } from "../../lib/error-status";

import { ChevronLeft, ChevronRight, LockKeyhole, Search, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { useText } from "./Components";
import { AccountName } from "./AccountName";
import { Byline } from "./Profile";
import type { Identity } from "../../lib/hub";
import type { Run } from "./pages";
import "./profile-connections.css";

type Kind = "followers" | "following";
type Person = { handle: string; name: string; avatar?: string | null; following?: boolean; verification?: Identity["verification"] };
type ListProps = { handle: string; kind: Kind; viewer: string; run: Run };
type Page = { people: Person[]; nextCursor: string | null };

function ConnectionsList({ handle, kind, viewer, run }: ListProps) {
  const { t, path } = useText();
  const [query, setQuery] = useState("");
  const term = query.trim().replace(/^@/, "");
  return <>
    <label className="ac-connections-search">
      <Search size={18} aria-hidden />
      <input type="search" dir="auto" enterKeyHint="search" autoComplete="off" maxLength={60} value={query}
        onChange={e => setQuery(e.currentTarget.value)}
        aria-label={t("ابحث بالاسم أو اسم المستخدم", "Search by name or username")}
        placeholder={t("الاسم أو اسم المستخدم", "Name or username")} />
    </label>
    <ConnectionResults key={term} {...{ handle, kind, viewer, run, term, t, path }} />
  </>;
}

function ConnectionResults({ handle, kind, viewer, run, term, t, path }: ListProps & {
  term: string;
  t: (ar: string, en: string) => string; path: (url: string) => string;
}) {
  const [rows, setRows] = useState<Person[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [failure,setFailure] = useState<unknown>();
  const [status, setStatus] = useState<"loading" | "ready" | "private" | "error">("loading");
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const [changing, setChanging] = useState<string | null>(null);
  const [actionError, setActionError] = useState(false);
  const request = useRef<AbortController | null>(null);

  async function read(next: string | null, controller: AbortController) {
    const params = new URLSearchParams({ handle, kind });
    if (term) params.set("q", term);
    if (next) params.set("cursor", next);
    try {
      const r = await fetch("/api/hub/follows?" + params, { signal: controller.signal, cache: "no-store" });
      if (r.status === 403) {
        if (!controller.signal.aborted) {
          setRows([]);
          setCursor(null);
          setStatus("private");
        }
        return;
      }
      if (!r.ok) throw r.status;
      const result: Page = await r.json();
      // Never trust the payload shape: a malformed body must land in the
      // error state, not crash the render tree.
      if (!result || typeof result !== "object" || !Array.isArray(result.people) ||
          !(result.nextCursor === null || typeof result.nextCursor === "string"))
        throw new Error();
      if (!controller.signal.aborted) {
        setRows(previous => next ? [
          ...previous,
          ...result.people.filter(person => !previous.some(p => p.handle === person.handle)),
        ] : result.people);
        setCursor(result.nextCursor);
        setStatus("ready");
      }
    } catch (error) {
      if (!controller.signal.aborted) {setFailure(error);setStatus("error");}
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    const timer = window.setTimeout(() => void read(null, controller), term ? 250 : 0);
    return () => {
      window.clearTimeout(timer);
      request.current?.abort();
    };
    // Identity changes remount the keyed results so stale responses cannot render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [retry]);

  function more() {
    if (busy || !cursor) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    setStatus("ready");
    void read(cursor, controller);
  }

  async function toggle(person: Person) {
    if (changing || person.following === undefined) return;
    setChanging(person.handle);
    setActionError(false);
    const on = !person.following;
    const saved = await run({ type: "follow", handle: person.handle, on });
    if (saved) {
      setRows(current => viewer === handle && kind === "following" && !on
        ? current.filter(row => row.handle !== person.handle)
        : current.map(row => row.handle === person.handle ? { ...row, following: on } : row));
    } else setActionError(true);
    setChanging(null);
  }

  return <div className="ac-connections-results" aria-busy={busy || status === "loading"}>
    {status === "loading" && <p role="status">{t("جارٍ التحميل…", "Loading…")}</p>}
    {status === "private" && <p role="status"><LockKeyhole size={19} aria-hidden />{withStatus(403,t("صاحب الحساب مخلي قائمة اللي بيتابعهم خاصة.", "This account’s following list is private."))}</p>}
    {!!rows.length && <ul>{rows.map(person => <li key={person.handle}>
      <Link className="ac-person" href={path("u/" + person.handle)} onClick={event => {
        if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) event.currentTarget.closest("dialog")?.close();
      }}>
        <Byline person={{ handle: person.handle, displayName: person.name, avatar: person.avatar, verification: person.verification }} />
      </Link>
      {viewer && viewer !== person.handle && person.following !== undefined &&
        <button type="button" className={person.following ? "ac-soft ac-connection-action" : "ac-btn ac-connection-action"}
          disabled={changing !== null} aria-label={person.following
            ? t("إلغاء متابعة " + person.name, "Unfollow " + person.name)
            : t("متابعة " + person.name, "Follow " + person.name)}
          onClick={() => void toggle(person)}>
          {person.following ? t("إلغاء المتابعة", "Unfollow")
            : kind === "followers" && viewer === handle ? t("رد المتابعة", "Follow back") : t("متابعة", "Follow")}
        </button>}
    </li>)}</ul>}
    {actionError && <p role="alert">{t("المتابعة ما اتغيّرتش. جرّب تاني.", "Couldn’t update the follow. Try again.")}</p>}
    {status === "ready" && !rows.length && <p role="status">{term ? t("مفيش نتائج للبحث ده.", "No matching accounts.") : kind === "followers" ? t("مفيش متابعين لسه.", "No followers yet.") : t("القائمة فاضية.", "This list is empty.")}</p>}
    {status === "error" && <p role="status">{withStatus(failure,t("تعذّر تحميل القائمة.", "Couldn’t load the list."))}</p>}
    {cursor ? <button className="ac-soft ac-connections-more" type="button" disabled={busy} onClick={more}>
      {busy ? t("جارٍ التحميل…", "Loading…") : status === "error" ? t("جرّب تاني", "Try again") : t("عرض المزيد", "Load more")}
    </button> : status === "error" && <button className="ac-soft ac-connections-more" type="button" onClick={() => {
      setStatus("loading");
      setRetry(retry + 1);
    }}>{t("جرّب تاني", "Try again")}</button>}
  </div>;
}

export default function ProfileConnections({ handle, displayName, verification, viewer, run, followers, following, likes, published }: {
  handle: string; displayName: string; verification?: Identity["verification"]; viewer: string; run: Run; followers: number; following: number; likes: number; published: number;
}) {
  const { t, en } = useText();
  const label = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const [view, setView] = useState<{ kind: Kind; session: number } | null>(null);
  const session = useRef(0);
  const tabs = [["followers", t("المتابعون", "Followers"), followers], ["following", t("يتابع", "Following"), following]] as const;
  function open(kind: Kind) {
    setView({ kind, session: ++session.current });
    if (!dialog.current?.open) {
      dialog.current?.showModal();
      close.current?.focus();
    }
  }
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport || !view) return;
    const resize = () => {
      dialog.current?.style.setProperty("--connections-height", viewport.height + "px");
      dialog.current?.style.setProperty("--connections-top", viewport.offsetTop + "px");
    };
    resize();
    viewport.addEventListener("resize", resize);
    viewport.addEventListener("scroll", resize);
    return () => {
      viewport.removeEventListener("resize", resize);
      viewport.removeEventListener("scroll", resize);
    };
  }, [view]);
  const Back = en ? ChevronLeft : ChevronRight;
  return <>
    <div className="ac-stats ac-connections-stats">
      {tabs.map(([kind, title, count]) => <button type="button" key={kind} aria-haspopup="dialog" onClick={() => open(kind)}>
        <strong>{count}</strong>{title}
      </button>)}
      <span><strong>{likes}</strong>{t("إعجابات", "Likes")}</span>
      <span><strong>{published}</strong>{t("أعمال منشورة", "Published works")}</span>
    </div>
    <dialog ref={dialog} className="ac-connections" aria-labelledby={label} onClose={() => setView(null)}
      onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      <section className="ac-connections-body">
        <header>
          <button ref={close} className="ac-icon" type="button" onClick={() => dialog.current?.close()}
            aria-label={t("إغلاق القائمة", "Close list")}><Back className="ac-connections-back" /><X className="ac-connections-x" /></button>
          <h3 dir="auto" id={label}><AccountName name={displayName} verification={verification} /></h3>
        </header>
        {view && <>
          <div className="ac-connections-tabs" aria-label={t("قوائم المتابعة", "Connection lists")} role="group">
            {tabs.map(([kind, title, count]) => <button key={kind} type="button" aria-pressed={view.kind === kind}
              onClick={() => { if (view.kind !== kind) open(kind); }}><span>{title}</span> <bdi>{count}</bdi></button>)}
          </div>
          <ConnectionsList key={view.session} {...{ handle, kind: view.kind, viewer, run }} />
        </>}
      </section>
    </dialog>
  </>;
}
