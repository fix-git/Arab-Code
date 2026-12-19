"use client";
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import Link from "next/link";
import { FileText, Search, X } from "lucide-react";
import { helpGroups, helpPath, type HelpLang } from "../../lib/help-content";

type SearchEntry = { slug:string; title:string; summary:string; group:string; groupId:string; index:string };
const simplify = (s:string) => s.normalize("NFKC").toLowerCase()
  .replace(/[\u0640\u064b-\u065f\u0670]/g,"")
  .replace(/[٠-٩۰-۹]/g,d=>String(d.charCodeAt(0)%16))
  .replace(/[أإآٱ]/g,"ا").replace(/ى/g,"ي").replace(/ة/g,"ه")
  .replace(/[^\p{L}\p{N}]+/gu," ").trim();

export function HelpSearch({lang, entries, prominent = false}: {lang:HelpLang; entries:SearchEntry[]; prominent?:boolean}) {
  const en=lang==="en", dialog=useRef<HTMLDialogElement>(null), input=useRef<HTMLInputElement>(null), resultList=useRef<HTMLUListElement>(null);
  const [query, setQuery]=useState(""), [group,setGroup]=useState("");
  useEffect(()=>{
    const fit=()=>{
      const el=dialog.current;
      if(!el?.open)return;
      const viewport=window.visualViewport;
      const height=viewport?.height??innerHeight;
      el.style.setProperty("--finder-height",height+"px");
      el.style.setProperty("--finder-top",(viewport?.offsetTop??0)+"px");
      el.toggleAttribute("data-compact",height<510);
    };
    const search=(event: KeyboardEvent)=>{
      if (!prominent&&(event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="k"&&!event.defaultPrevented) {
        if(document.querySelector("dialog[open]")) return;
        event.preventDefault();
        dialog.current?.showModal();
        input.current?.focus();
        fit();
      }
    };
    const viewport=window.visualViewport;
    const watch=new MutationObserver(fit);
    if(dialog.current)watch.observe(dialog.current,{attributes:true,attributeFilter:["open"]});
    window.addEventListener("resize",fit);
    viewport?.addEventListener("resize",fit);
    viewport?.addEventListener("scroll",fit);
    document.addEventListener("keydown",search);
    return ()=>{
      watch.disconnect();
      window.removeEventListener("resize",fit);
      viewport?.removeEventListener("resize",fit);
      viewport?.removeEventListener("scroll",fit);
      document.removeEventListener("keydown",search);
    };
  },[prominent]);
  const normalized=simplify(query), words=normalized.split(" ").filter(Boolean);
  const scoped=group?entries.filter(entry=>entry.groupId===group):entries;
  const results=words.length ? scoped.map(entry=>{
    const title=simplify(entry.title), summary=simplify(entry.summary+" "+entry.group);
    const all=title+" "+summary+" "+simplify(entry.index);
    const score=words.every(word=>all.includes(word))
      ? words.reduce((n,word)=>n+(title.includes(word)?6:summary.includes(word)?3:1),0)+(title.includes(normalized)?8:0) : 0;
    return {entry,score};
  }).filter(x=>x.score).sort((a,b)=>b.score-a.score).map(x=>x.entry) : scoped.slice(0,4);
  function keys(e:ReactKeyboardEvent<HTMLDialogElement>){
    if(e.key==="Escape"){e.preventDefault();e.currentTarget.close();return;}
    if(e.nativeEvent.isComposing)return;
    const links=Array.from(resultList.current?.querySelectorAll<HTMLAnchorElement>("a")??[]);
    const fromInput=e.target===input.current, index=links.indexOf(e.target as HTMLAnchorElement);
    if(!links.length||(!fromInput&&index<0))return;
    if(e.key==="Enter"&&fromInput){e.preventDefault();links[0].click();return;}
    if(e.key!=="ArrowUp"&&e.key!=="ArrowDown")return;
    e.preventDefault();
    if(e.key==="ArrowUp"&&index===0)input.current?.focus();
    else links[fromInput?(e.key==="ArrowDown"?0:links.length-1):(index+(e.key==="ArrowDown"?1:-1)+links.length)%links.length]?.focus();
  }
  return <>
    <button type="button" className={prominent?"ac-search hc-search-large":"ac-search hc-search-top"} aria-haspopup="dialog"
      aria-label={en?"Search articles":"ابحث في المقالات"}
      onClick={()=>{dialog.current?.showModal();input.current?.focus();}}>
      <Search aria-hidden/><span>{en?"Search articles…":"ابحث في المقالات…"}</span><kbd dir="ltr">Ctrl K</kbd>
    </button>
    <dialog ref={dialog} className="ac-finder hc-search-dialog" aria-label={en?"Search help articles":"البحث في مقالات المساعدة"}
      onKeyDown={keys} onClose={()=>{setQuery("");setGroup("");}} onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close();}}>
      <div className="ac-finder-panel">
        <div className="ac-row ac-finder-field">
          <Search aria-hidden/><input ref={input} type="search" dir="auto" maxLength={100} value={query} onChange={e=>setQuery(e.target.value)}
            aria-label={en?"Search articles":"ابحث في المقالات"} placeholder={en?"Try “reset password”":"جرّب «نسيت كلمة المرور»"}/>
          <button type="button" className="ac-icon" aria-label={en?"Close search":"اقفل البحث"} onClick={()=>dialog.current?.close()}><X aria-hidden/></button>
        </div>
        <div className="ac-chips hc-search-filters" role="group" aria-label={en?"Filter by collection":"فلترة حسب القسم"}>
          <button type="button" aria-pressed={!group} onClick={()=>setGroup("")}>{en?"All":"الكل"}</button>
          {helpGroups.map(c=><button type="button" aria-pressed={group===c.id} onClick={()=>setGroup(c.id)} key={c.id}>{c.title[lang]}</button>)}
        </div>
        <div className="ac-finder-results hc-results">
          <p role="status">{words.length ? en ? results.length+" results" : "النتائج: "+new Intl.NumberFormat("ar").format(results.length) : en ? "Suggested articles" : "مقالات مقترحة"}</p>
          {results.length ? <ul ref={resultList}>{results.map(entry=><li key={entry.slug}>
            <Link href={helpPath(lang,entry.slug)} className="ac-finder-work" onClick={()=>dialog.current?.close()}>
              <FileText aria-hidden/><span><strong>{entry.title}</strong><small>{entry.group}</small></span>
            </Link>
          </li>)}</ul> : <p>{en?"No articles match. Try a shorter search.":"ملقيناش مقال مطابق. جرّب كلمات أقصر."}</p>}
        </div>
        <div className="hc-search-keys"><span><kbd>↑</kbd> <kbd>↓</kbd> {en?"Navigate":"تنقّل"}</span><span><kbd>Enter</kbd> {en?"Open":"افتح"}</span><span><kbd>Esc</kbd> {en?"Close":"اقفل"}</span></div>
      </div>
    </dialog>
  </>;
}
