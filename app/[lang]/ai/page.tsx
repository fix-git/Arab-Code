import { redirect } from "next/navigation";
import { currentUser } from "../../../lib/auth/session";
import { index } from "../../../lib/auth/crypto";
import Chat from "../../chat/Chat";
type Props = { params: Promise<{ lang: string }> };
export async function generateMetadata({ params }: Props) {
  return {
    title:
      (await params).lang === "en"
        ? "AI assistant | Arab code"
        : "المساعد الذكي | Arab code",
    robots: { index: false, follow: false },
  };
}
export default async function Assistant({ params }: Props) {
  const { lang } = await params;
  const user = await currentUser();
  if (!user) redirect("/" + lang + "/login");
  return <Chat storageKey={"arab-chat:" + index("chat-history", user.id)} />;
}
