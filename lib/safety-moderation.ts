export const views = ["overview","analytics","accounts","works","reports","comments","live-comments","account","audit"] as const;
export type ModerationView = typeof views[number];
export type ModerationPatch =
 | {type:"ban"; handle:string; until:number|null}
 | {type:"warn"; handle:string; message:string}
 | {type:"work"; id:string; action:"hide"|"restore"|"delete"|"approve";message?:string}
 | {type:"comment"; id:string; action:"approve"|"delete"}
 | {type:"comment"; id:string; item:string; action:"delete-live"}
 | {type:"comment"; id:string; item:string; action:"warn"; message:string}
 | {type:"premoderation"; enabled:boolean}
 | {type:"report"; id:string; action:"close"|"reopen"};
export const moderationId = /^[a-zA-Z0-9_-]{1,76}$/;
export function parseModeration(v: unknown): ModerationPatch|null {
 if (!v || typeof v!=="object" || Array.isArray(v)) return null;
 const x=v as Record<string,unknown>;
 const handle=typeof x.handle==="string" && /^[a-z][a-z0-9_-]{2,23}$/.test(x.handle) ? x.handle : "";
 const id=typeof x.id==="string" && moderationId.test(x.id) ? x.id : "";
 switch(x.type) {
  case "ban": return handle && (x.until===null || x.until===0 || (typeof x.until==="number" && Number.isSafeInteger(x.until) && x.until>Date.now() && x.until<Date.now()+366*86400000)) ? {type:x.type,handle,until:x.until} : null;
  case "warn": return handle && typeof x.message==="string" && x.message.trim() && x.message.length<=720 && !x.message.includes("\0") ? {type:x.type,handle,message:x.message.trim()} : null;
  case "premoderation": return typeof x.enabled==="boolean" ? {type:x.type,enabled:x.enabled} : null;
  case "work": {
   if (!id || (x.action!=="hide" && x.action!=="restore" && x.action!=="delete" && x.action!=="approve")) return null;
   if (x.message!==undefined && ((x.action!=="hide" && x.action!=="delete") ||
       typeof x.message!=="string" || !x.message.trim() || x.message.length>720 || x.message.includes("\0"))) return null;
   return {type:x.type,id,action:x.action,...(typeof x.message==="string"?{message:x.message.trim()}:{})};
  }
  case "comment": {
   if (!id) return null;
   if (x.action==="approve"||x.action==="delete") return {type:x.type,id,action:x.action};
   const item=typeof x.item==="string"&&moderationId.test(x.item)?x.item:"";
   if(!item) return null;
   if(x.action==="delete-live") return {type:x.type,id,item,action:x.action};
   if(x.action==="warn"&&typeof x.message==="string"&&x.message.trim()&&x.message.length<=720&&!x.message.includes("\0"))
     return {type:x.type,id,item,action:x.action,message:x.message.trim()};
   return null;
  }
  case "report": return id && (x.action==="close"||x.action==="reopen") ? {type:x.type,id,action:x.action} : null;
  default: return null;
 }
}
