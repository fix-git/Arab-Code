"use client";
import { useEffect,useRef,useState } from "react";

type TurnstileApi = {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  remove(id: string): void;
};
declare global { interface Window { turnstile?: TurnstileApi } }

const siteKey=process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
export const turnstileEnabled=!!siteKey;

export default function Turnstile({ action,onToken,en }: {
  action:"signup"|"reset_password"; onToken:(token:string)=>void; en:boolean;
}) {
  const ref=useRef<HTMLDivElement>(null),callbackRef=useRef(onToken);
  const [failed,setFailed]=useState(false),[attempt,retry]=useState(0);
  useEffect(()=>{callbackRef.current=onToken;},[onToken]);
  useEffect(()=>{
    if(!siteKey||!ref.current)return;
    let active=true,id:string|undefined;
    setFailed(false);callbackRef.current("");
    const fail=()=>{if(active){callbackRef.current("");setFailed(true);}};
    const render=()=>{
      if(!active||!window.turnstile||!ref.current||id)return;
      try{
        id=window.turnstile.render(ref.current,{
          sitekey:siteKey,action,"refresh-expired":"auto",
          size:"flexible",theme:"auto",
          callback:(token:string)=>{if(active){setFailed(false);callbackRef.current(token);}},
          "error-callback":fail,
          "expired-callback":()=>{if(active)callbackRef.current("");},
          "timeout-callback":fail,
        });
      }catch{fail();}
    };
    let script=document.getElementById("cf-turnstile-script") as HTMLScriptElement|null;
    if(!window.turnstile&&!script){
      script=document.createElement("script");script.id="cf-turnstile-script";
      script.src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async=true;document.head.appendChild(script);
    }
    script?.addEventListener("load",render);
    script?.addEventListener("error",fail);
    const timer=window.setTimeout(()=>{if(!window.turnstile)fail();},8000);
    render();
    return()=>{
      active=false;window.clearTimeout(timer);
      script?.removeEventListener("load",render);script?.removeEventListener("error",fail);
      if(id)try{window.turnstile?.remove(id);}catch{}
    };
  },[action,attempt]);

  if(!siteKey)return null;
  return <div><div ref={ref}/>{failed&&<p role="status">
    {en?"Verification could not load. ":"التحقق ما اشتغلش. "}
    <button type="button" onClick={()=>{
      if(!window.turnstile)document.getElementById("cf-turnstile-script")?.remove();
      retry(n=>n+1);
    }}>{en?"Try again":"حاول تاني"}</button>
  </p>}</div>;
}
