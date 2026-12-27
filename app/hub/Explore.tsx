"use client";
import { withStatus } from "../../lib/error-status";

import { ChevronLeft, ChevronRight, Search, SearchX } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { exploreKinds, type ExploreKind, type ExplorePage, type ExploreSort } from "../../lib/explore";
import { types, type Snapshot } from "../../lib/hub";
import { CommentHost } from "./Comments";
import { useText } from "./Components";
import { Engagement,useSocial } from "./Engagement";
import { Timeline } from "./Timeline";
import type { Run } from "./pages";
import { useReactions } from "./useReactions";
import "./explore.css";

type ResponseState = { key: string; page?: ExplorePage; error?: number };
const absent: ExplorePage["items"] = [];

export function Explore({ base, sources, send, pinnedPosts }: { pinnedPosts?: React.ReactNode; base: Snapshot; sources: string[]; send: Run }) {
  const { en, t } = useText();
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<ExploreKind>("all");
  const [sort, setSort] = useState<ExploreSort>("new");
  const [trail, setTrail] = useState<string[]>([]);
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<ResponseState>();
  const heading = useRef<HTMLHeadingElement>(null);
  const focusAfterPage = useRef(false);
  const term = query.trim().replace(/^@/, "").toLowerCase();
  const after = trail.at(-1) ?? "";
  const key = JSON.stringify([term, kind, sort, after, attempt]);
  const current = result?.key === key ? result : undefined;
  const page = current?.page;
  const includePins = !term && (kind === "all" || kind === "post") && !!pinnedPosts;
  const items = useMemo(() => {
    if (!includePins) return page?.items ?? absent;
    const pinned = new Set(base.works.filter(w => w.live && w.pinned > 0).map(w => w.id));
    return page?.items.filter(w => !pinned.has(w.id)) ?? absent;
  }, [page, base.works, includePins]);
  const shown = useMemo(() => ({ ...base, works: items }), [base, items]);
  const social=useSocial(shown,"explore");
  const { data, run } = useReactions(social.data, send, shown);
  const labels = types(t);
  const forward = en ? ChevronRight : ChevronLeft;
  const backward = en ? ChevronLeft : ChevronRight;
  const Next = forward;
  const Previous = backward;
  const fmt = new Intl.NumberFormat(en ? "en" : "ar-EG");

  useEffect(() => {
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const qs = new URLSearchParams({ q: term, kind, sort, ...(after ? { after } : {}) });
        const response = await fetch("/api/explore?" + qs, { cache: "no-store", signal: ctrl.signal });
        if (!response.ok) throw response.status;
        const page: ExplorePage = await response.json();
        if (!Array.isArray(page.items)) throw 503;
        if (!ctrl.signal.aborted) setResult({ key, page });
      } catch (error) {
        if (!ctrl.signal.aborted) setResult({ key, error: typeof error === "number" ? error : 0 });
      }
    }, term && !after ? 260 : 0);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [key, term, kind, sort, after]);

  useEffect(() => {
    if (!current || !focusAfterPage.current) return;
    focusAfterPage.current = false;
    heading.current?.focus();
  }, [current]);

  function first() {
    focusAfterPage.current = false;
    setTrail([]);
  }

  const error = current?.error === 401
    ? t("سجّل الدخول من جديد عشان تكمّل الاستكشاف.", "Sign in again to continue exploring.")
    : current?.error === 429
      ? t("طلبات كتير في وقت قصير. استنى شوية وحاول تاني.", "Too many requests. Wait a moment and try again.")
      : t("تعذّر تحميل الأعمال. حاول تاني.", "Could not load works. Try again.");

  return <section className="ac-explore-results" aria-labelledby="ac-explore-results">
    <form role="search" className="ac-box ac-explore-controls" onSubmit={e => e.preventDefault()}>
      <div className="ac-explore-fields">
        <label>
          {t("ابحث في الأعمال", "Search work")}
          <span className="ac-explore-search">
            <Search aria-hidden />
            <input type="search" maxLength={80} value={query} dir="auto"
              onChange={e => { setQuery(e.target.value); first(); }}
              placeholder={t("العنوان، التقنية، المؤلف…", "Title, technology, author…")} />
          </span>
        </label>
        <label>
          {t("الترتيب", "Sort")}
          <select value={sort} onChange={e => { setSort(e.target.value as ExploreSort); first(); }}>
            <option value="new">{t("الأحدث", "Latest")}</option>
            <option value="top">{t("الأكثر تفاعلًا", "Popular")}</option>
          </select>
        </label>
      </div>
      <div className="ac-chips" role="group" aria-label={t("نوع العمل", "Work type")}>
        {exploreKinds.map(value => <button key={value} type="button" aria-pressed={kind === value}
          onClick={() => { setKind(value); first(); }}>{value === "all" ? t("الكل", "All") : labels[value]}</button>)}
      </div>
    </form>
    <h2 id="ac-explore-results" ref={heading} tabIndex={-1}>{t("نتائج الاستكشاف", "Explore results")}</h2>
    {includePins && !after && pinnedPosts}
    <div aria-busy={!current} className="ac-explore-page">
      {!current ? <div className="ac-explore-loading" role="status" aria-label={t("جارٍ تحميل الأعمال", "Loading works")}>
        {Array.from({ length: 6 }, (_, i) => <div key={i} className="ac-box" aria-hidden />)}
      </div> : current.error !== undefined ? <div className="ac-box ac-explore-empty">
        <p role="alert">{withStatus(current.error,error)}</p>
        <button className="ac-soft" type="button" onClick={() => retry(n => n + 1)}>{t("حاول مجددًا", "Try again")}</button>
      </div> : !items.length && includePins && !after ? null : !items.length ? <div className="ac-box ac-explore-empty">
        <SearchX aria-hidden />
        <p role="status">{t("مفيش أعمال مطابقة.", "No matching works.")}</p>
      </div> : <CommentHost sources={sources} data={data} run={run} workId="">
        <Engagement.Provider value={social.controls}><Timeline items={data.works} sources={sources} run={run}/></Engagement.Provider>
      </CommentHost>}
    </div>
    {(trail.length > 0 || page?.next) && <nav className="ac-explore-pager" aria-label={t("صفحات الاستكشاف", "Explore pages")}>
      <button type="button" className="ac-soft" disabled={trail.length === 0 || !current}
        onClick={() => { focusAfterPage.current = true; setTrail(old => old.slice(0, -1)); }}>
        <Previous aria-hidden />{t("السابق", "Previous")}
      </button>
      <small role="status">{t("صفحة ", "Page ")}{fmt.format(trail.length + 1)}</small>
      <button type="button" className="ac-soft" disabled={!page?.next}
        onClick={() => {
          if (!page?.next) return;
          focusAfterPage.current = true;
          setTrail(old => [...old, page.next!]);
        }}>{t("التالي", "Next")}<Next aria-hidden /></button>
    </nav>}
  </section>;
}
