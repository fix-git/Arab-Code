import { redirect } from "next/navigation";
import LoginForm from "../../login/LoginForm";
import { currentUser } from "../../../lib/auth/session";
import { requiresEmailVerification } from "../../../lib/auth/email-verification";
import { configured } from "../../../lib/auth/oauth";
type Props = {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ error?: string; mode?: string }>;
};
export async function generateMetadata({ params }: Props) {
  return {
    title:
      (await params).lang === "en"
        ? "Log in"
        : "تسجيل الدخول",
    robots: { index: false, follow: false },
  };
}
export default async function LoginPage({ params, searchParams }: Props) {
  const lang = (await params).lang === "en" ? "en" : "ar";
  if (await currentUser().catch(() => null)) redirect("/" + lang + "/home");
  const query = await searchParams;
  return (
    <LoginForm
      error={query.error === "existing" ? "existing" : query.error === "oauth"}
      startRegistration={query.mode === "register"}
      verifyEmail={requiresEmailVerification()}
      google={configured("google")}
      github={configured("github")}
      vanitasx={configured("vanitasx")}
    />
  );
}
