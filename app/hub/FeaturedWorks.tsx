"use client";
import Link from "next/link";
import {useEffect,useState} from "react";
import {Star} from "lucide-react";
import {useText} from "./Components";
import {types,type Kind} from "../../lib/hub";
import type {FeaturedEntry} from "../../lib/featured-works";
import "./featured-works.css";

export function FeaturedWorks(){
  const {t,path}=useText();
  const [works,set]=useState<FeaturedEntry[]>([]);
  useEffect(()=>{
    const controller=new AbortController();
    let refresh=0;
    async function update(){
      const request=++refresh;
      try{
        const r=await fetch("/api/featured",{cache:"no-store",signal:controller.signal});
        if(!r.ok)throw Error();
        const data=await r.json();
        if(!controller.signal.aborted&&request===refresh)set(Array.isArray(data.works)?data.works:[]);
      }catch{if(!controller.signal.aborted&&request===refresh)set([]);}
    }
    void update();
    const timer=setInterval(()=>{set(old=>old.filter(w=>w.expiresAt!==null&&w.expiresAt>Date.now()));void update();},15000);
    window.addEventListener("focus",update);
    return()=>{controller.abort();clearInterval(timer);window.removeEventListener("focus",update);};
  },[]);
  useEffect(()=>{
    const until=works.reduce((first,w)=>Math.min(first,w.expiresAt??Infinity),Infinity);
    if(!Number.isFinite(until)||until-Date.now()>2147483647)return;
    const timer=setTimeout(()=>set(old=>old.filter(w=>w.expiresAt!==null&&w.expiresAt>Date.now())),Math.max(0,until-Date.now()));
    return()=>clearTimeout(timer);
  },[works]);
  if(!works.length)return null;
  const kinds=types(t);
  return <section className="ac-featured" aria-labelledby="ac-featured-title">
    <h2 id="ac-featured-title"><Star size={18} aria-hidden /> {t("الأعمال المميّزة","Featured works")}</h2>
    <ol>{works.map(w=><li key={w.id}>
      <Link className="ac-box ac-featured-tile" href={path("work/"+w.id)}>
        <span className="ac-featured-rank" aria-hidden>{w.rank}</span>
        <span><strong dir="auto">{w.title}</strong><small>{kinds[w.kind as Kind]} · <bdi>@{w.handle}</bdi></small></span>
      </Link>
    </li>)}</ol>
  </section>;
}
