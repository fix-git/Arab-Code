"use client";

import { useEffect,useRef,useState,type PointerEvent } from "react";
import { Crop,RotateCcw,X } from "lucide-react";
import { appLogoColor,defaultLogoColor,logoMaxBytes,logoMaxPixels } from "../../lib/oauth-app-media";
import styles from "../oauth-provider.module.css";

type T=(ar:string,en:string)=>string;
type View={zoom:number;x:number;y:number};
const initial:View={zoom:1,x:.5,y:.5};
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const size=256;

export function LogoColorField({t,value,change}:{t:T;value:string;change:(s:string)=>void}){
 return <div className={styles.colorInputs}>
  <label>{t("لون دائرة الشعار","Badge background color")}
   <input type="color" aria-label={t("اختيار لون الدائرة","Choose badge color")} value={appLogoColor(value)??defaultLogoColor} onChange={e=>change(e.currentTarget.value)}/>
  </label>
  <label>HEX<input aria-label={t("رمز اللون HEX","HEX color")} dir="ltr" spellCheck={false} maxLength={7} value={value} placeholder={defaultLogoColor} onChange={e=>change(e.currentTarget.value)}/></label>
 </div>;
}

export default function OAuthLogoCrop({file,initialColor,busy,t,close,save}:{
 file:File;initialColor?:string|null;busy:boolean;t:T;close:()=>void;save:(img:File,color:string)=>Promise<boolean>;
}){
 const dialog=useRef<HTMLDialogElement>(null),canvas=useRef<HTMLCanvasElement>(null),circle=useRef<HTMLCanvasElement>(null);
 const drag=useRef<{id:number;px:number;py:number;x:number;y:number;edge:number}|null>(null);
 const [img,setImg]=useState<HTMLImageElement>(),[view,setView]=useState<View>(initial);
 const [color,setColor]=useState(appLogoColor(initialColor)??defaultLogoColor),[error,setError]=useState(""),[rendering,setRendering]=useState(false);
 const waiting=busy||rendering;
 useEffect(()=>{
  const d=dialog.current;
  if(d&&!d.open)d.showModal();
  return()=>{if(d?.open)d.close();};
 },[]);
 useEffect(()=>{
  const url=URL.createObjectURL(file);
  const texture=new Image();
  texture.onload=()=>{
   if(texture.naturalWidth<1 || texture.naturalHeight<1 || texture.naturalWidth*texture.naturalHeight>logoMaxPixels)setError("image");
   else setImg(texture);
  };
  texture.onerror=()=>setError("image");texture.src=url;
  return()=>{texture.onload=null;texture.onerror=null;URL.revokeObjectURL(url);};
 },[file]);

 const side=img?Math.min(img.naturalWidth,img.naturalHeight)/view.zoom:0;
 const spanX=img?img.naturalWidth-side:0,spanY=img?img.naturalHeight-side:0;
 useEffect(()=>{
  if(!img)return;
  function paint(n:HTMLCanvasElement|null){
   const ctx=n?.getContext("2d");
   if(!n||!ctx||!img)return;
   ctx.clearRect(0,0,n.width,n.height);
   ctx.imageSmoothingQuality="high";
   ctx.drawImage(img,spanX*view.x,spanY*view.y,side,side,0,0,n.width,n.height);
  }
  paint(canvas.current);paint(circle.current);
 },[img,side,spanX,spanY,view.x,view.y]);

 function start(e:PointerEvent<HTMLCanvasElement>){
  if(!img||waiting||e.button!==0)return;
  e.currentTarget.setPointerCapture(e.pointerId);
  drag.current={id:e.pointerId,px:e.clientX,py:e.clientY,x:view.x,y:view.y,edge:e.currentTarget.getBoundingClientRect().width};
 }
 function move(e:PointerEvent<HTMLCanvasElement>){
  const d=drag.current;if(!d||d.id!==e.pointerId||d.edge<1)return;
  setView(v=>({...v,x:spanX<1?v.x:clamp(d.x-(e.clientX-d.px)*side/d.edge/spanX),y:spanY<1?v.y:clamp(d.y-(e.clientY-d.py)*side/d.edge/spanY)}));
 }
 async function confirm(){
  const n=canvas.current,c=appLogoColor(color);
  if(!n||!img||!c||waiting||error==="image")return;
  setRendering(true);setError("");
  try{
   const bytes=await new Promise<Blob|null>(resolve=>n.toBlob(resolve,"image/webp",.94));
   if(!bytes||bytes.size>logoMaxBytes||!["image/webp","image/png"].includes(bytes.type)){setError("encode");return;}
   if(!await save(new File([bytes],"oauth-logo."+ (bytes.type==="image/png"?"png":"webp"),{type:bytes.type}),c))setError("upload");
  }catch{setError("encode");}finally{setRendering(false);}
 }
 return <dialog ref={dialog} className={styles.cropDialog} aria-labelledby="oauth-crop-title" onCancel={e=>{e.preventDefault();if(!waiting)close();}}>
  <div className={styles.cropHead}>
   <span><Crop size={21}/><h2 id="oauth-crop-title">{t("قص صورة التطبيق","Crop your app logo")}</h2></span>
   <button type="button" className="ac-soft" aria-label={t("إغلاق","Close")} onClick={close} disabled={waiting}><X size={18}/></button>
  </div>
  <p>{t("اسحب الصورة جوّه الإطار أو استخدم أشرطة التحريك عشان تختار الجزء اللي هيظهر.","Drag inside the frame, or use the sliders to choose the part that will appear.")}</p>
  {error==="image"?<p role="alert" className={styles.feedback}>{t("مش قادر أفتح الصورة. جرّب صورة صالحة بأبعاد أصغر.","Could not open the image. Try a valid image with smaller dimensions.")}</p>:
   <div className={styles.cropGrid}>
    <div className={styles.cropStage}>
     <canvas ref={canvas} width={size} height={size} aria-label={t("جزء الصورة اللي هيتحفظ","Area that will be saved")} onPointerDown={start} onPointerMove={move} onLostPointerCapture={()=>{drag.current=null;}}/>
    </div>
    <div className={styles.cropPreview}>
     <span className={styles.cropCircle} style={{backgroundColor:appLogoColor(color)??defaultLogoColor}}><canvas ref={circle} width={128} height={128} aria-hidden="true"/></span>
     <small>{t("معاينة الدائرة","Badge preview")}</small>
    </div>
   </div>}
  {!img&&!error&&<p role="status">{t("جارٍ فتح الصورة…","Loading image…")}</p>}
  {img&&<div className={styles.cropControls}>
   <label>{t("التكبير","Zoom")}<input type="range" dir="ltr" min={1} max={5} step={.01} value={view.zoom} disabled={waiting} onChange={e=>setView(v=>({...v,zoom:Number(e.target.value)}))}/></label>
   <label>{t("تحريك أفقي","Horizontal position")}<input type="range" dir="ltr" min={0} max={1} step={.01} value={view.x} disabled={waiting||spanX<1} onChange={e=>setView(v=>({...v,x:Number(e.target.value)}))}/></label>
   <label>{t("تحريك رأسي","Vertical position")}<input type="range" dir="ltr" min={0} max={1} step={.01} value={view.y} disabled={waiting||spanY<1} onChange={e=>setView(v=>({...v,y:Number(e.target.value)}))}/></label>
   <button type="button" className="ac-soft" disabled={waiting} onClick={()=>setView(initial)}><RotateCcw size={16}/>{t("توسيط وإعادة الضبط","Center and reset")}</button>
  </div>}
  {img&&<LogoColorField t={t} value={color} change={setColor}/>}
  {error&&error!=="image"&&<p role="alert" className={styles.feedback}>{t("الشعار ما اتحفظش. جرّب تاني أو اختار صورة تانية.","The logo wasn’t saved. Try again or choose a different image.")}</p>}
  <div className={styles.bar}>
   <button type="button" className="ac-btn" disabled={!img||!appLogoColor(color)||waiting} onClick={()=>void confirm()}>{waiting?t("جارٍ حفظ الشعار…","Saving logo…"):t("اعتماد القص وحفظ الشعار","Apply crop and save logo")}</button>
   <button type="button" className="ac-soft" onClick={close} disabled={waiting}>{t("إلغاء","Cancel")}</button>
  </div>
 </dialog>;
}
