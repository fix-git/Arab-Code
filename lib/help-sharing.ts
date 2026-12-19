import { helpGuides, helpPath, sectionLink, type HelpLang } from "./help-content";
import { models } from "./models";
import { siteOrigin } from "./site";

export function articleShare(lang:HelpLang, slug:unknown) {
  const guide=typeof slug==="string"&&helpGuides.find(g=>g.slug===slug);
  if(!guide)return null;
  const url=siteOrigin+helpPath(lang,guide.slug);
  const title=guide.title[lang];
  const markdown=["# "+title,guide.summary[lang],
    ...guide.sections.flatMap(section=>{
      const link=sectionLink(section,lang);
      return ["## "+section.title[lang], section.body[lang],
        ...(section.code?["```"+section.code.language+"\n"+section.code.source+"\n```"]:[]),
        ...(link?["["+link.label+"]("+siteOrigin+link.href+")"]:[])];
    }),
    (lang==="en"?"Source: ":"المصدر: ")+url].join("\n\n");
  const agentPrompt=(lang==="en"?"Explain this Arab Code article briefly.":"اشرح لي مقال عرب كود ده باختصار.")+"\n\n"+url;
  const prompt=lang==="en"
    ? `Explain this Arab Code article briefly. If the link won't open, ask me for the text.\n\n${url}`
    : `اشرح لي مقال عرب كود ده باختصار. لو الرابط ما فتحش، اطلب مني النص.\n\n${url}`;
  const chatGPT=new URL("https://chatgpt.com/");
  const claude=new URL("https://claude.ai/new");
  for (const chat of [chatGPT,claude]) chat.searchParams.set("q",prompt);
  return {slug:guide.slug,title,url,markdown,prompt,agentPrompt,chatGPT:chatGPT.toString(),claude:claude.toString()};
}

export function helpAgentPath(lang:HelpLang,slug:string,agent:string) {
  const query=new URLSearchParams({article:slug,agent});
  return "/"+lang+"/ai?"+query;
}
export function helpAgent(value:unknown) {
  return typeof value==="string"?models.find(model=>model.id===value):undefined;
}

// Resolve only published articles in this repository. Never make an HTTP request
// to a URL taken from a user's chat. The URL indicates which static guide to read.
export function publicHelpReference(message:string) {
  for (const raw of message.matchAll(/(?:^|[\s(<\[`])(https:\/\/[^\s<>()[\]{}"'`]+)/g)) {
    const candidate=raw[1].replace(/[.,!?،؟]+$/,"");
    const url=URL.parse(candidate);
    if (!url || url.origin!==siteOrigin || url.username || url.password || url.search) continue;
    const parts=url.pathname.match(/^\/(ar|en)\/help\/(?:articles|markdown)\/([a-z0-9-]+)$/);
    if (!parts) continue;
    const lang:HelpLang=parts[1]==="ar"?"ar":"en";
    const article=articleShare(lang,parts[2]);
    if (article) return { title:article.title, path:helpPath(lang,article.slug), text:article.markdown };
  }
}
