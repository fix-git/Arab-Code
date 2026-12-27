import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import LoginForm from "../../login/LoginForm";
import { currentUser } from "../../../lib/auth/session";
import { requiresEmailVerification } from "../../../lib/auth/email-verification";
import { configured } from "../../../lib/auth/oauth";
type Props = {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ error?: string; mode?: string; link?: string }>;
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
  if (query.mode === "register") redirect(`/${lang}/signup`);
  return (
    <LoginForm
      linkOffer={query.error === "existing" && query.link === "vanitasx" && (await cookies()).has("__Host-arab-vx-pending")}
      error={query.error === "existing" ? "existing" : query.error === "oauth"}
      startRegistration={false}
      verifyEmail={requiresEmailVerification()}
      google={configured("google")}
      github={configured("github")}
      vanitasx={configured("vanitasx")}
      discord={configured("discord")}
      vercel={configured("vercel")}
    />
  );
}
