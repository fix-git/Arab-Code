import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HelpCenter } from "../../../../help/HelpCenter";
import { helpGuides, helpPath, type HelpLang } from "../../../../../lib/help-content";
import { seoMetadata } from "../../../../../lib/seo";
type Props = {params:Promise<{lang:HelpLang;slug:string}>};
export async function generateMetadata({params}:Props):Promise<Metadata> {
  const {lang,slug}=await params;
  const guide=helpGuides.find(g=>g.slug===slug);
  if (!guide) notFound();
  return seoMetadata({lang,title:guide.title[lang]+" | Arab Code",description:guide.summary[lang],
    path:helpPath(lang,slug),pathFor:(other)=>helpPath(other,slug),type:"article"});
}
export default async function Page({params}:Props) {
  const {lang,slug}=await params;
  const guide=helpGuides.find(g=>g.slug===slug);
  if (!guide) notFound();
  return <HelpCenter lang={lang} guide={guide}/>;
}
