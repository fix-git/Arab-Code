import type { Metadata } from "next";
import Waiting from "../../login/Waiting";

export async function generateMetadata({ params }: {params:Promise<{lang:string}>}): Promise<Metadata> {
  return {
    title: (await params).lang === "en" ? "Check your email" : "تأكيد البريد الإلكتروني",
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

export default function CheckEmail() {
  return <Waiting />;
}
