import type { Metadata } from "next";
import { HelpCenter } from "../../help/HelpCenter";
import { helpPath, type HelpLang } from "../../../lib/help-content";
import { siteOrigin } from "../../../lib/site";
type Props = {params:Promise<{lang:HelpLang}>};
export async function generateMetadata({params}: Props): Promise<Metadata> {
  const {lang}=await params;
  return {title:lang==="en"?"Arab Code Help Center":"مركز مساعدة عرب كود",
    description:lang==="en"?"Guides for your Arab Code account, projects, and support.":"دليل الحساب والمشاريع والدعم في عرب كود.",
    alternates:{canonical:siteOrigin+helpPath(lang),languages:{ar:siteOrigin+helpPath("ar"),en:siteOrigin+helpPath("en")}}};
}
export default async function Page({params}: Props) {
  return <HelpCenter lang={(await params).lang}/>;
}
