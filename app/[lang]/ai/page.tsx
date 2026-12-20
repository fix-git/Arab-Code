import { StatusPage } from "../../StatusPage";
import { failureStatus } from "../../../lib/error-status";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentUser } from "../../../lib/auth/session";
import { index } from "../../../lib/auth/crypto";
import { articleShare, helpAgent, helpAgentPath } from "../../../lib/help-sharing";
import Chat from "../../chat/Chat";
import LoadingMark from "../../LoadingMark";
import "../../hub/portal.css";
type Props = { params: Promise<{ lang: string }>; searchParams:Promise<{article?:string|string[];agent?:string|string[]}> };
export async function generateMetadata({ params }: Props) {
  return {
    title:
      (await params).lang === "en"
        ? "AI assistant | Arab code"
        : "المساعد الذكي | Arab code",
    robots: { index: false, follow: false },
  };
}
export default async function Assistant({ params,searchParams }: Props) {
  const lang = (await params).lang==="en"?"en":"ar";
  const query=await searchParams;
  const shared=articleShare(lang,query.article);
  const model=helpAgent(query.agent);
  const article=shared&&model?{slug:shared.slug,draft:shared.agentPrompt,model:model.id}:undefined;
  const user = await currentUser().catch((error: unknown) => ({ failure: failureStatus(error, 503) }));
  if (user && "failure" in user) return <StatusPage lang={lang} status={user.failure} />;
  if (!user) {
    if(!shared||!model)redirect("/"+lang+"/login");
    const en=lang==="en";
    return <main className="ac ac-guest"><section className="ac-main">
      <h1>{en?"Explain with Arab Code":"اشرح مع وكلاء عرب كود"}</h1>
      <div className="ac-box ac-stack">
        <h2>{shared.title}</h2>
        <p>{en?"Sign in in a new tab, then come back and open the explanation draft.":"سجّل الدخول في تبويب جديد، وبعدها ارجع هنا وافتح مسودة الشرح."}</p>
        <div className="ac-row ac-wrap">
          <Link className="ac-btn" href={"/"+lang+"/login"} target="_blank" rel="noopener">{en?"Sign in":"تسجيل الدخول"}</Link>
          <a className="ac-soft" href={helpAgentPath(lang,shared.slug,model.id)}>{en?"Open explanation draft":"افتح مسودة الشرح"}</a>
          <a className="ac-soft" href={shared.url}>{en?"Back to article":"ارجع للمقال"}</a>
        </div>
      </div>
    </section></main>;
  }
  return (
    <>
      <LoadingMark en={lang === "en"} />
      <Chat key={article&&shared?shared.slug+":"+article.model:"chat"} storageKey={"arab-chat:" + index("chat-history", user.id)} article={article}/>
    </>
  );
}
