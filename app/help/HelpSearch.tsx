"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Search, X } from "lucide-react";
import { helpPath, type HelpLang } from "../../lib/help-content";

type SearchEntry = { slug:string; title:string; summary:string; group:string; index:string };
const simplify = (s:string) => s.normalize("NFKC").toLowerCase()
  .replace(/[\u0640\u064b-\u065f\u0670]/g,"")
  .replace(/[٠-٩۰-۹]/g,d=>String(d.charCodeAt(0)%16))
  .replace(/[أإآٱ]/g,"ا").replace(/ى/g,"ي").replace(/ة/g,"ه")
  .replace(/[^\p{L}\p{N}]+/gu," ").trim();

export function HelpSearch({lang, entries, prominent = false}: {lang:HelpLang; entries:SearchEntry[]; prominent?:boolean}) {
  const en=lang==="en", dialog=useRef<HTMLDialogElement>(null), input=useRef<HTMLInputElement>(null);
  const [query, setQuery]=useState("");
  useEffect(()=>{
    if (prominent) return;
    const search=(event: KeyboardEvent)=>{
      if ((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="k"&&!event.defaultPrevented) {
        const open = document.querySelector("dialog[open]");
        if(open) return;
        event.preventDefault();
        dialog.current?.showModal();
        input.current?.focus();
      }
    };
    document.addEventListener("keydown",search);
    return ()=>document.removeEventListener("keydown",search);
  },[prominent]);
  const normalized=simplify(query);
  const words=normalized.split(" ").filter(Boolean);
  const results=words.length ? entries.map(entry=>{
    const title=simplify(entry.title), summary=simplify(entry.summary+" "+entry.group);
    const all=title+" "+summary+" "+simplify(entry.index);
    const score=words.every(word=>all.includes(word))
      ? words.reduce((n,word)=>n+(title.includes(word)?6:summary.includes(word)?3:1),0)+(title.includes(normalized)?8:0) : 0;
    return {entry,score};
  }).filter(x=>x.score).sort((a,b)=>b.score-a.score).map(x=>x.entry) : entries.slice(0,4);
  return <>
    <button type="button" className={prominent?"hc-search-button hc-search-large":"hc-search-button"} aria-haspopup="dialog"
      onClick={()=>{dialog.current?.showModal();input.current?.focus();}}>
      <Search aria-hidden /><span>{en?"Search articles":"ابحث في المقالات"}</span><kbd dir="ltr">Ctrl K</kbd>
    </button>
    <dialog ref={dialog} className="hc-search-dialog" aria-label={en?"Search help articles":"البحث في مقالات المساعدة"}
      onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();e.currentTarget.close();}}}
      onClose={()=>setQuery("")} onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close();}}>
      <div className="hc-search-field">
        <Search aria-hidden /><input ref={input} type="search" dir="auto" maxLength={100} value={query} onChange={e=>setQuery(e.target.value)}
          aria-label={en?"Search articles":"ابحث في المقالات"} placeholder={en?"Try “reset password”":"جرّب «نسيت كلمة المرور»"}/>
        <button type="button" className="hc-square" aria-label={en?"Close search":"اقفل البحث"} onClick={()=>dialog.current?.close()}><X aria-hidden /></button>
      </div>
      <div className="hc-results">
        <p role="status">{words.length ? en ? results.length+" results" : "النتائج: "+new Intl.NumberFormat("ar").format(results.length) : en ? "Suggested articles" : "مقالات مقترحة"}</p>
        {results.length ? <ul>{results.map(entry=><li key={entry.slug}>
          <Link href={helpPath(lang,entry.slug)} onClick={()=>dialog.current?.close()}>
            <span><small>{entry.group}</small><strong>{entry.title}</strong></span><ArrowUpRight aria-hidden />
          </Link>
        </li>)}</ul> : <p>{en?"No articles match. Try a shorter search.":"ملقيناش مقال مطابق. جرّب كلمات أقصر."}</p>}
      </div>
    </dialog>
  </>;
}
