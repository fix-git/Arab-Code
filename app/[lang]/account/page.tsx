import { redirect } from "next/navigation";
import { currentUser } from "../../../lib/auth/session";
import Account from "./Account";
type Props = { params: Promise<{ lang: string }> };
export async function generateMetadata({ params }: Props) {
  return {
    title:
      (await params).lang === "en"
        ? "Account | Arab code"
        : "حسابي | Arab code",
    robots: { index: false, follow: false },
  };
}
export default async function AccountPage({ params }: Props) {
  const lang = (await params).lang === "en" ? "en" : "ar";
  const user = await currentUser().catch(() => undefined);
  if (user === null) redirect("/" + lang + "/login");
  if (!user)
    return (
      <main style={{ maxWidth: 480, margin: "20vh auto", padding: 24 }}>
        {lang === "en"
          ? "Could not load your account. Please try again."
          : "تعذّر تحميل حسابك. حاول مرة أخرى."}{" "}
        <a href={"/" + lang}>{lang === "en" ? "Home" : "الرئيسية"}</a>
      </main>
    );
  return (
    <Account
      name={user.name}
      email={user.email}
      provider={user.provider}
      verified={user.verified}
    />
  );
}
