import { notFound, redirect } from "next/navigation";
import LoginForm from "../../login/LoginForm";
import { currentUser } from "../../../lib/auth/session";
import { requiresEmailVerification } from "../../../lib/auth/email-verification";
import { configured } from "../../../lib/auth/oauth";
import { oauthEnabled, validatedOAuthRequest } from "../../../lib/auth/oauth-provider";

type Props = {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ authorization?: string | string[] }>;
};

export async function generateMetadata({ params }: Props) {
  return {
    title: (await params).lang === "en" ? "Sign up" : "إنشاء حساب",
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

export default async function SignupPage({ params, searchParams }: Props) {
  const lang = (await params).lang === "en" ? "en" : "ar";
  const { authorization } = await searchParams;
  let application;
  // An app may request signup before consent. Revalidate on this route too.
  if (authorization !== undefined) {
    if (typeof authorization !== "string" || !oauthEnabled()) notFound();
    const request = await validatedOAuthRequest(new URLSearchParams(authorization), true);
    if (!request) notFound();
    const { client, params: fields } = request;
    application = {
      name: client.name,
      logo: client.logo,
      color: client.logo_color,
      host: new URL(fields.redirect_uri).hostname,
      query: new URLSearchParams(fields).toString(),
    };
  }
  if (await currentUser().catch(() => null)) {
    redirect(application ? `/${lang}/oauth/authorize?${application.query}` : `/${lang}/home`);
  }
  return (
    <LoginForm
      application={application}
      error={false}
      startRegistration
      verifyEmail={requiresEmailVerification()}
      google={configured("google")}
      github={configured("github")}
      vanitasx={configured("vanitasx")}
      discord={configured("discord")}
      vercel={configured("vercel")}
    />
  );
}
