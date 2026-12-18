import type { Metadata } from "next";
import Activate from "../../login/Activate";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function ActivationPage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  return <Activate lang={(await params).lang === "en" ? "en" : "ar"} />;
}
