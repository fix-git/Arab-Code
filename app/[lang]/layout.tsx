import type { Metadata } from "next";
import { notFound } from "next/navigation";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/vazirmatn";
import "../home.css";

type Props = { params: Promise<{ lang: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const en = (await params).lang === "en";
  return {
    title: en
      ? "Arab code | Arab developer community"
      : "Arab code | مجتمع المطورين العرب",
    description: en
      ? "Explore code and share your projects with Arab developers."
      : "انشر مشاريعك، شارك أكوادك، وتعلّم من تجارب مطورين عرب في Arab code.",
    icons: { icon: "/light.logo.svg" },
  };
}
export default async function Layout({
  children,
  params,
}: Props & { children: React.ReactNode }) {
  const { lang } = await params;
  if (lang !== "ar" && lang !== "en") notFound();
  return (
    <html lang={lang} dir={lang === "en" ? "ltr" : "rtl"}>
      <body>{children}</body>
    </html>
  );
}
