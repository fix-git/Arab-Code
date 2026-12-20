import type { Metadata } from "next";
import { HelpCenter } from "../../help/HelpCenter";
import { helpPath, type HelpLang } from "../../../lib/help-content";
import { seoMetadata } from "../../../lib/seo";
type Props = {params:Promise<{lang:HelpLang}>};
export async function generateMetadata({params}: Props): Promise<Metadata> {
  const {lang}=await params;
  return seoMetadata({lang,
    title:lang==="en"?"Arab Code Help Center":"مركز مساعدة عرب كود",
    description:lang==="en"?"Guides for your Arab Code account, projects, and support.":"دليل الحساب والمشاريع والدعم في عرب كود.",
    path:helpPath(lang), pathFor:(other)=>helpPath(other)});
}
export default async function Page({params}: Props) {
  return <HelpCenter lang={(await params).lang}/>;
}
