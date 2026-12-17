import type { Metadata } from "next";
import "@fontsource-variable/space-grotesk";
import "@fontsource-variable/vazirmatn";
import "./home.css";

export const metadata: Metadata = {
  title: "Arab code | مجتمع المطورين العرب",
  description:
    "انشر مشاريعك، شارك أكوادك، وتعلّم من تجارب مطورين عرب في Arab code.",
  icons: { icon: "/light.logo.svg" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}
