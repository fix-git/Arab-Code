import type { Metadata } from "next";
import Activate from "../../login/Activate";

export async function generateMetadata({ params }: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  return {
    title: (await params).lang === "en"
      ? "Confirm your email | Arab Code"
      : "تأكيد البريد الإلكتروني | عرب كود",
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

export default async function ActivationPage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  return <Activate lang={(await params).lang === "en" ? "en" : "ar"} />;
}
