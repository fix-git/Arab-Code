import { failureStatus } from "../../../lib/error-status";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { appealProof } from "../../../lib/auth/session";
import { store } from "../../../lib/auth/store";
import type { Appeal } from "../../../lib/appeals";
import { MemberAppeals } from "../../hub/MemberAppeals";

type Params = {params:Promise<{lang:string}>};
export async function generateMetadata({params}:Params): Promise<Metadata> {
  return { title: (await params).lang === "en" ? "Appeals | Arab code" : "الاستئنافات | عرب كود", robots:{index:false,follow:false}, referrer:"no-referrer" };
}
export default async function AppealsPage({params}:Params) {
  const lang = (await params).lang === "en" ? "en" : "ar";
  const proof = await appealProof();
  if (!proof) redirect("/" + lang + "/login");
  let data: {appeals: Appeal[]; limited: boolean} | null;
  try {
    data = await store({op:"appealMine",...proof});
  } catch (error) {
    return <MemberAppeals lang={lang} limited={proof.limited} failure={failureStatus(error,503)} initial={[]} />;
  }
  if (!data) redirect("/" + lang + "/login");
  return <MemberAppeals lang={lang} limited={data.limited} initial={data.appeals} />;
}
