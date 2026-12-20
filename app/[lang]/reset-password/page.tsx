import type { Metadata } from "next";
import ResetPasswordForm from "../../login/ResetPasswordForm";

export async function generateMetadata({ params }: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  return {
    title: (await params).lang === "en" ? "Reset your password" : "إعادة تعيين كلمة المرور",
    robots: { index: false, follow: false },
  };
}

export default function ResetPasswordPage() {
  return <ResetPasswordForm />;
}
