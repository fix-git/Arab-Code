export type FeaturedEntry = {
  id: string; title: string; handle: string; kind: string;
  rank: number | null; expiresAt: number | null;
};
export type FeaturedPatch = {id:string;remove:true}|{id:string;rank:number;expiresAt:number};
export type FeaturedCommand =
  | {op:"featuredFeed"}
  | {op:"featuredAdmin";hash:string;ownerKey:string;term:string}
  | {op:"featuredWrite";hash:string;ownerKey:string;patch:FeaturedPatch};
export const maxFeaturedRank=20;
export function parseFeatured(v:unknown):FeaturedPatch|null {
  if(!v||typeof v!=="object"||Array.isArray(v)) return null;
  const p=v as Record<string,unknown>;
  if(typeof p.id!=="string"||!/^[a-zA-Z0-9_-]{1,48}$/.test(p.id))return null;
  if(p.remove===true&&Object.keys(p).length===2)return {id:p.id,remove:true};
  if(Object.keys(p).length!==3||typeof p.rank!=="number"||!Number.isInteger(p.rank)||p.rank<1||p.rank>maxFeaturedRank||
     typeof p.expiresAt!=="number"||!Number.isSafeInteger(p.expiresAt)||p.expiresAt<=Date.now()||p.expiresAt>Date.now()+366*86400000)return null;
  return {id:p.id,rank:p.rank,expiresAt:p.expiresAt};
}
