import { StatusPage } from "../../StatusPage";
import { failureStatus } from "../../../lib/error-status";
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
  const user = await currentUser().catch((error: unknown) => ({ failure: failureStatus(error, 503) }));
  if (user && "failure" in user) return <StatusPage lang={lang} status={user.failure} />;
  if (!user) redirect("/" + lang + "/login");
  return (
    <Account
      name={user.name}
      email={user.email}
      provider={user.provider}
      verified={user.verified}
    />
  );
}
