import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { HelpCenter } from "../../../../help/HelpCenter";
import { helpGroups, helpGuides, helpPath, type HelpLang } from "../../../../../lib/help-content";
import { articleLd, breadcrumbLd, ldJson, seoMetadata } from "../../../../../lib/seo";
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
  const group = helpGroups.find((entry) => entry.id === guide.group);
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      articleLd({ lang, title: guide.title[lang], description: guide.summary[lang], path: helpPath(lang, slug) }),
      breadcrumbLd([
        { name: lang === "en" ? "Home" : "الرئيسية", path: "/" + lang },
        { name: group?.title[lang] || (lang === "en" ? "Help Center" : "مركز المساعدة"), path: helpPath(lang) },
        { name: guide.title[lang], path: helpPath(lang, slug) },
      ]),
    ],
  };
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(structuredData) }} />
    <HelpCenter lang={lang} guide={guide}/>
  </>;
}
