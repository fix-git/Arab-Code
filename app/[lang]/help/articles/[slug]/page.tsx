import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HelpCenter } from "../../../../help/HelpCenter";
import { helpGuides, helpPath, type HelpLang } from "../../../../../lib/help-content";
import { siteOrigin } from "../../../../../lib/site";
type Props = {params:Promise<{lang:HelpLang;slug:string}>};
export async function generateMetadata({params}:Props):Promise<Metadata> {
  const {lang,slug}=await params;
  const guide=helpGuides.find(g=>g.slug===slug);
  if (!guide) notFound();
  return {title:guide.title[lang]+" | Arab Code",description:guide.summary[lang],
    alternates:{canonical:siteOrigin+helpPath(lang,slug),languages:{ar:siteOrigin+helpPath("ar",slug),en:siteOrigin+helpPath("en",slug)}}};
}
export default async function Page({params}:Props) {
  const {lang,slug}=await params;
  const guide=helpGuides.find(g=>g.slug===slug);
  if (!guide) notFound();
  return <HelpCenter lang={lang} guide={guide}/>;
}
