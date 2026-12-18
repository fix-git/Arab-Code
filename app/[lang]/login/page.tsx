import { redirect } from "next/navigation";
import LoginForm from "../../login/LoginForm";
import { currentUser } from "../../../lib/auth/session";
import { requiresEmailVerification } from "../../../lib/auth/email-verification";
import { configured } from "../../../lib/auth/oauth";
type Props = {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ error?: string }>;
};
export async function generateMetadata({ params }: Props) {
  return {
    title:
      (await params).lang === "en"
        ? "Log in | Arab code"
        : "تسجيل الدخول | Arab code",
  };
}
export default async function LoginPage({ params, searchParams }: Props) {
  const lang = (await params).lang === "en" ? "en" : "ar";
  if (await currentUser().catch(() => null)) redirect("/" + lang + "/home");
  return (
    <LoginForm
      error={(await searchParams).error === "oauth"}
      verifyEmail={requiresEmailVerification()}
      google={configured("google")}
      github={configured("github")}
    />
  );
}
