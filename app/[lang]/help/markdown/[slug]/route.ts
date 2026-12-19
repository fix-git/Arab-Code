import { articleShare } from "../../../../../lib/help-sharing";

type Context={params:Promise<{lang:string;slug:string}>};
export async function GET(_req:Request,{params}:Context) {
  const {lang,slug}=await params;
  if(lang!=="ar"&&lang!=="en")return new Response(null,{status:404});
  const article=articleShare(lang,slug);
  if(!article)return new Response(null,{status:404});
  // Plain text keeps Markdown readable inline and prevents interpretation as HTML.
  return new Response(article.markdown+"\n",{headers:{
    "Content-Type":"text/plain; charset=utf-8",
    "X-Content-Type-Options":"nosniff",
    "X-Robots-Tag":"noindex",
  }});
}
