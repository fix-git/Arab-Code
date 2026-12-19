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
  const prompt=lang==="en"
    ? `Explain the Arab Code article “${title}” in simple terms and summarize the key steps. If you can’t open the link, ask me for the article text.\n\n${url}`
    : `اشرح لي مقال عرب كود «${title}» بطريقة بسيطة، ولخّص أهم الخطوات. لو ماقدرتش تفتح الرابط اطلب مني نص المقال.\n\n${url}`;
  const agentDraft=lang==="en"
    ? "Explain this Arab Code article in simple terms and summarize the key steps. Use the article text below.\n\n"+markdown
    : "اشرح لي مقال عرب كود ده بطريقة بسيطة، ولخّص أهم الخطوات اعتمادًا على النص المرفق.\n\n"+markdown;
  const chatGPT=new URL("https://chatgpt.com/");
  chatGPT.searchParams.set("q",prompt);
  return {slug:guide.slug,title,url,markdown,prompt,agentDraft,chatGPT:chatGPT.toString()};
}

export function helpAgentPath(lang:HelpLang,slug:string,agent:string) {
  const query=new URLSearchParams({article:slug,agent});
  return "/"+lang+"/ai?"+query;
}
export function helpAgent(value:unknown) {
  return typeof value==="string"?models.find(model=>model.id===value):undefined;
}
