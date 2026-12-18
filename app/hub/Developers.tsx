"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Search, UsersRound, X } from "lucide-react";
import type { Identity } from "../../lib/hub";
import { Byline } from "./Profile";
import { useText } from "./Components";
import "./developers.css";

type Page = { rows: Identity[]; next: string | null };
type Result = { key: string; page?: Page; error?: boolean };

export function Developers({ ownHandle, team }: { ownHandle: string; team?: Identity }) {
  const { t, path, en } = useText();
  const [query, setQuery] = useState("");
  const [trail, setTrail] = useState<string[]>([]);
  const [result, setResult] = useState<Result>();
  const [attempt, retry] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);
  const term = query.trim().toLowerCase().replace(/^@/, "");
  const after = trail.at(-1) ?? "";
  const key = JSON.stringify([term, after, attempt]);
  const current = result?.key === key ? result : undefined;
  const previous = trail.length;
  const next = current?.page?.next;
  const teamMatch = team && !after && (!term ||
    (team.handle + " " + team.displayName + " عرب كود").toLowerCase().includes(term));
  const rows = current?.page
    ? [...(teamMatch ? [team] : []), ...current.page.rows]
    : [];
  useEffect(() => {
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ page: "1", q: term, after });
        const response = await fetch("/api/profile/search?" + params, { signal: ctrl.signal });
        if (!response.ok) throw Error("Directory request failed");
        const page: Page = await response.json();
        if (!Array.isArray(page.rows)) throw Error("Unexpected page");
        if (!ctrl.signal.aborted) setResult({ key, page });
      } catch {
        if (!ctrl.signal.aborted) setResult({ key, error: true });
      }
    }, term ? 230 : 0);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [key, term, after]);
  useEffect(() => {
    if (current?.page && moveFocus.current) {
      moveFocus.current = false;
      results.current?.focus();
    }
  }, [current]);

  function search(value: string) {
    setQuery(value);
    setTrail([]);
  }

  const Forward = en ? ChevronRight : ChevronLeft;
  const Back = en ? ChevronLeft : ChevronRight;
  return (
    <section className="ac-developers" aria-labelledby="ac-developers-search">
      <div className="ac-box ac-developers-toolbar">
        <h2 id="ac-developers-search">{t("اعثر على مطوّر", "Find a developer")}</h2>
        <p>{t("ابحث عن أعضاء المجتمع بالاسم أو اسم المستخدم.", "Search community members by name or handle.")}</p>
        <div className="ac-developers-input">
          <Search aria-hidden />
          <input ref={input} type="search" dir="auto" maxLength={60}
            aria-label={t("بحث عن مطوّر", "Search developers")}
            placeholder={t("الاسم أو @اسم_المستخدم", "Name or @handle")}
            value={query} onChange={(e) => search(e.target.value)} />
          {query && (
            <button type="button" className="ac-icon"
              aria-label={t("مسح البحث", "Clear search")}
              onClick={() => { search(""); input.current?.focus(); }}>
              <X aria-hidden />
            </button>
          )}
        </div>
      </div>
      <div ref={results} tabIndex={-1} aria-busy={!current} className="ac-developers-results">
        <p className="ac-developers-status" role="status">
          {!current ? t("جارٍ تحميل المطوّرين…", "Loading developers…") :
            current.error ? t("تعذّر تحميل دليل المطوّرين.", "Could not load the developer directory.") :
              rows.length ? t(`صفحة ${previous + 1}`, `Page ${previous + 1}`) : t("مفيش نتائج بالاسم ده.", "No developers found.")}
        </p>
        {!current ? (
          <div className="ac-developers-grid" aria-hidden>
            {Array.from({ length: 6 }, (_, i) => <div className="ac-box ac-developers-loading" key={i} />)}
          </div>
        ) : current.error ? (
          <button type="button" className="ac-soft" onClick={() => retry(n => n + 1)}>
            {t("حاول تاني", "Try again")}
          </button>
        ) : rows.length ? (
          <ul className="ac-developers-grid">
            {rows.map(person => <li key={person.handle}>
              <Link className="ac-box ac-developer-card" href={path("u/" + person.handle)}>
                <Byline person={person} />
                {person.handle === ownHandle ? <small>{t("حسابك", "Your profile")}</small> : <Forward aria-hidden />}
              </Link>
            </li>)}
          </ul>
        ) : (
          <div className="ac-box ac-developers-empty"><UsersRound aria-hidden />
            {t("جرّب اسم مختلف أو امسح البحث.", "Try another name or clear your search.")}
          </div>
        )}
        {(previous > 0 || next) && (
          <nav className="ac-developers-pager" aria-label={t("صفحات دليل المطوّرين", "Developer directory pages")}>
            <button type="button" className="ac-soft" disabled={!previous || !current}
              onClick={() => { moveFocus.current = true; setTrail(stack => stack.slice(0, -1)); }}>
              <Back aria-hidden /> {t("السابق", "Previous")}
            </button>
            <button type="button" className="ac-soft" disabled={!next}
              onClick={() => { if (next) { moveFocus.current = true; setTrail(stack => [...stack, next]); } }}>
              {t("التالي", "Next")} <Forward aria-hidden />
            </button>
          </nav>
        )}
      </div>
    </section>
  );
}
