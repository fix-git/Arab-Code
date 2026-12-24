import { ChevronDown, Fingerprint, Globe2, Mail, ShieldCheck, UserRound } from "lucide-react";
import { StatusPage } from "../../../StatusPage";
import { failureStatus } from "../../../../lib/error-status";
import { notFound } from "next/navigation";
import { currentUser, sessionDigest } from "../../../../lib/auth/session";
import {
  consentProof,
  oauthEnabled,
  permissions,
  validatedOAuthRequest,
} from "../../../../lib/auth/oauth-provider";
import { configured } from "../../../../lib/auth/oauth";
import { requiresEmailVerification } from "../../../../lib/auth/email-verification";
import { oauthProfile, publicPicture } from "../../../../lib/auth/oauth-profile";
import { Avatar } from "../../../hub/Avatar";
import LoginForm from "../../../login/LoginForm";
import OAuthAppLogo from "../../../hub/OAuthAppLogo";
import OAuthConsentForm from "../../../hub/OAuthConsentForm";
import styles from "../../../oauth-consent.module.css";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "Authorize app",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
type Props = {
  params: Promise<{ lang: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function createdAgo(seconds: number, lang: "ar" | "en") {
  const days = Math.max(0, Math.floor((Date.now() / 1000 - seconds) / 86400));
  if (days === 0) return lang === "en" ? "Created less than a day ago" : "أُنشئ منذ أقل من يوم";
  const unit = days >= 365 ? "year" : days >= 31 ? "month" : "day";
  const amount = unit === "year" ? Math.floor(days / 365) : unit === "month" ? Math.floor(days / 30) : days;
  const age = new Intl.RelativeTimeFormat(lang).format(-amount, unit);
  return (lang === "en" ? "Created " : "أُنشئ ") + age;
}

export default async function Page({ params, searchParams }: Props) {
  if (!oauthEnabled()) notFound();
  const lang = (await params).lang === "en" ? "en" : "ar",
    en = lang === "en";
  const t = (ar: string, english: string) => (en ? english : ar);
  const raw = await searchParams,
    p = new URLSearchParams();
  for (const [name, value] of Object.entries(raw))
    for (const entry of Array.isArray(value) ? value : value === undefined ? [] : [value])
      p.append(name, entry);

  let input, user;
  try {
    input = await validatedOAuthRequest(p, true);
    if (input) user = await currentUser();
  } catch (error) {
    return (
      <StatusPage
        lang={lang}
        status={failureStatus(error, 503)}
        title={t("تعذّر تحميل طلب الموافقة", "Can’t load the authorization request")}
        hint={t(
          "ما شاركناش أي بيانات. ارجع للتطبيق وجرّب تاني بعد شوية.",
          "No data was shared. Return to the app and try again shortly.",
        )}
      />
    );
  }
  if (!input)
    return (
      <StatusPage
        lang={lang}
        status={400}
        title={t("طلب التطبيق غير صالح", "Invalid application request")}
        hint={t(
          "ما شاركناش أي بيانات. ارجع للتطبيق وابدأ تسجيل الدخول من جديد.",
          "No data was shared. Go back to the app and restart sign-in.",
        )}
      />
    );
  const { client, params: fields } = input,
    destination = new URL(fields.redirect_uri);
  if (!user) {
    return (
      <LoginForm
        error={raw.error === "existing" ? "existing" : raw.error === "oauth"}
        startRegistration={false}
        google={configured("google")}
        github={configured("github")}
        vanitasx={configured("vanitasx")}
        discord={configured("discord")}
        vercel={configured("vercel")}
        verifyEmail={requiresEmailVerification()}
        application={{
          name: client.name,
          logo: client.logo,
          color: client.logo_color,
          host: destination.hostname,
          query: new URLSearchParams(fields).toString(),
        }}
      />
    );
  }

  // Affiliation is pinned to the registered OAuth client and callback, never to app-entered names or URLs.
  const isArabAI =
    client.id === "8tftwrupA6idGCIZ9Pzenn46_3tvjj15BYTJ6ixum5c" &&
    fields.redirect_uri === "https://arabai.bmg-inc.web.id/api/auth/arabcode/callback";
  const rights = permissions(fields.scope);
  const details = !!client.show_details && !!(client.description || client.homepage);
  const handle = user.handle;
  const [profile, session] = await Promise.all([
    oauthProfile(handle).catch(() => undefined),
    sessionDigest(),
  ]);
  const displayName = profile?.displayName || (!handle ? user.name : "");
  const account = { handle, displayName, avatar: profile?.avatar };
  const canApprove = session && user.verified && !user.id.startsWith("agent:");
  const owner = client.owner_handle ? "@" + client.owner_handle : client.owner_name;
  const users = client.active_users;
  return (
    <main className={styles.shell} lang={lang} dir={en ? "ltr" : "rtl"}>
      <div className={styles.frame}>
        <header className={styles.bar}>
          <a dir="ltr" href={`/${lang}`} className={styles.brand}>
            <img src="/arab-code-email-mark.png" width="30" height="30" alt="" />
            Arab code
          </a>
          <a
            className={styles.help}
            href={`/${lang}/help/articles/oauth-apps`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {t("مساعدة", "Help")}
          </a>
        </header>
        <section className={styles.request} aria-labelledby="oauth-consent-title">
          <div className={styles.hero}>
            <OAuthAppLogo name={client.name} logo={client.logo} color={client.logo_color} />
            <div>
              <p>{t("تسجيل الدخول إلى", "Sign in to")}</p>
              <h1 id="oauth-consent-title">
                <bdi>{client.name}</bdi>
              </h1>
              {owner && (
                <p>
                  {t("بواسطة", "by")} <bdi>{owner}</bdi>
                </p>
              )}
            </div>
          </div>
          <details className={styles.about}>
            <summary>
              {t("عن التطبيق الخارجي", "About this external app")}
              <ChevronDown aria-hidden />
            </summary>
            <div>
              <p>
                {isArabAI
                  ? t("Arab AI منصة تابعة لعرب كود.", "Arab AI is operated by Arab Code.")
                  : t(
                      "التطبيق ده مش مملوك لعرب كود ومش تابع ليها.",
                      "This app is not owned or operated by Arab Code.",
                    )}
              </p>
              {details && client.description && <p dir="auto">{client.description}</p>}
              {details && client.homepage && (
                <p>
                  <bdi dir="ltr">{new URL(client.homepage).hostname}</bdi>
                </p>
              )}
              <p>
                <time dateTime={new Date(client.created_at * 1000).toISOString()}>
                  {createdAgo(client.created_at, lang)}
                </time>
              </p>
              {users != null && (
                <p>
                  {users < 10
                    ? t("أقل من ١٠ مستخدمين على عرب كود", "Fewer than 10 Arab Code users")
                    : t("عدد الحسابات المرتبطة على عرب كود ", "Linked Arab Code accounts ") +
                      users.toLocaleString(lang)}
                </p>
              )}
            </div>
          </details>
          <div className={styles.body}>
            <div className={styles.account}>
              <Avatar person={account} />
              <div>
                <small>{t("حسابك على عرب كود", "Your Arab Code account")}</small>
                <div className={styles.name}>
                  {displayName && (
                    <strong>
                      <bdi>{displayName}</bdi>
                    </strong>
                  )}
                  {handle && <bdi dir="ltr">@{handle}</bdi>}
                </div>
              </div>
            </div>
            <div className={styles.heading}>
              <h2>{t("إيه اللي هيتشارك؟", "Personal user data")}</h2>
              <span>
                <ShieldCheck aria-hidden />
                {t("قراءة فقط", "Read only")}
              </span>
            </div>
            <ul className={styles.permissions}>
              {rights.email && (
                <li>
                  <Mail aria-hidden />
                  <span>
                    {t("بريدك الإلكتروني الأساسي وحالة توثيقه", "Email address and verification status")}
                  </span>
                </li>
              )}
              {rights.profile && (
                <li>
                  <UserRound aria-hidden />
                  <span>
                    {rights.picture
                      ? t(
                          "اسم العرض واسم المستخدم وصورتك العامة لو متاحة",
                          "Display name, username and public profile picture when available",
                        )
                      : t("اسم العرض واسم المستخدم", "Public display name and username")}
                  </span>
                </li>
              )}
              <li>
                <Fingerprint aria-hidden />
                <span>
                  {t(
                    "معرّف خاص بالتطبيق عشان يعرفك لما ترجع",
                    "An ID unique to this app so it can recognize you next time",
                  )}
                </span>
              </li>
            </ul>
            {canApprove && rights.profile && !rights.picture && publicPicture(account.avatar) && (
              <label className={styles.sharePicture}>
                <input form="oauth-consent" name="picture" value="share" type="checkbox" />
                {t("شارك صورتي العامة كمان", "Also share my public profile picture")}
              </label>
            )}
            {canApprove && session ? (
              <OAuthConsentForm
                fields={{ ...fields, approval: consentProof(session, fields, client.name) }}
                en={en}
                host={destination.hostname}
              />
            ) : (
              <p className={styles.signInNote} role="alert">
                {t("محتاج حساب ببريد موثّق عشان توافق.", "A verified account is required to authorize.")}
              </p>
            )}
          </div>
        </section>
        <p className={styles.destination}>
          <Globe2 aria-hidden />
          <span>
            {t("بعد اختيارك هترجع إلى", "You’ll be redirected to")} <bdi dir="ltr">{destination.origin}</bdi>
          </span>
        </p>
      </div>
    </main>
  );
}
