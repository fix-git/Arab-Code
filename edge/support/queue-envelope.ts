import { supportAddress, supportId } from "../../lib/support-mail";
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", {fatal:true});
const purpose = encoder.encode("arab-code:support-queue:v1");
const salt = encoder.encode("arab-code:queue-encryption-key:v1");
export const queuePayloadLimit = 60_000;
export type QueueEnvelope = {v:1;nonce:string;data:string};
type Message = {id:string;from:string;to:string;subject:string;text:string;html:string;truncated:boolean};

function url64(input:Uint8Array) {
  let chunks="";
  for(let i=0;i<input.length;i+=8192)
    chunks+=String.fromCharCode(...input.subarray(i,i+8192));
  return btoa(chunks).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
}
function from64(input:string) {
  return Uint8Array.from(atob(input.replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
}
async function queueKey(secret:string) {
  if(!supportId.test(secret))throw Error("Invalid support configuration");
  const imported=await crypto.subtle.importKey("raw",from64(secret),"HKDF",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"HKDF",hash:"SHA-256",salt,info:purpose},imported,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
function payload(value:unknown): value is Message {
  if(!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).length!==7)return false;
  const m=value as Record<string,unknown>;
  return m.to===supportAddress && typeof m.id==="string"&&supportId.test(m.id) &&
    typeof m.from==="string"&&m.from.trim().length>0&&m.from.length<=512 &&
    typeof m.subject==="string"&&m.subject.length<=1000 &&
    typeof m.text==="string"&&m.text.length<=12000 &&
    typeof m.html==="string"&&m.html.length<=24000 &&
    typeof m.truncated==="boolean";
}
export function stringifySupportMessage(message:Message) {
  if(!payload(message))throw Error("Invalid support message");
  let body=JSON.stringify(message);
  // Trim conservatively by encoded size as escaped control characters and
  // UTF-8 can consume multiple bytes per character.
  while(encoder.encode(body).byteLength>queuePayloadLimit){
    if(!message.text.length&&!message.html.length)throw Error("Invalid support message size");
    message={...message,text:message.text.slice(0,Math.floor(message.text.length/2)),html:message.html.slice(0,Math.floor(message.html.length/2)),truncated:true};
    body=JSON.stringify(message);
  }
  return body;
}
export async function sealQueue(body:string,secret:string):Promise<QueueEnvelope> {
  const input=encoder.encode(body);
  if(input.byteLength>queuePayloadLimit||!payload(JSON.parse(body)))throw Error("Invalid support queue payload");
  const nonce=crypto.getRandomValues(new Uint8Array(12));
  const data=await crypto.subtle.encrypt({name:"AES-GCM",iv:nonce,additionalData:purpose},await queueKey(secret),input);
  return {v:1,nonce:url64(nonce),data:url64(new Uint8Array(data))};
}
export async function openQueue(value:unknown,secret:string) {
  if(!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).length!==3)throw Error("Invalid support queue envelope");
  const {v,nonce,data}=value as Record<string,unknown>;
  if(v!==1||typeof nonce!=="string"||!/^[a-zA-Z0-9_-]{16}$/.test(nonce)||typeof data!=="string"||
    data.length<30||data.length>Math.ceil((queuePayloadLimit+16)*4/3)||!/^[a-zA-Z0-9_-]+$/.test(data))
    throw Error("Invalid support queue envelope");
  const nonceBytes=from64(nonce),encrypted=from64(data);
  if(url64(nonceBytes)!==nonce||url64(encrypted)!==data||encrypted.length>queuePayloadLimit+16)
    throw Error("Invalid support queue envelope");
  const clear=await crypto.subtle.decrypt({name:"AES-GCM",iv:nonceBytes,additionalData:purpose},await queueKey(secret),encrypted);
  const body=decoder.decode(clear);
  if(!payload(JSON.parse(body)))throw Error("Invalid support queue payload");
  return body;
}
