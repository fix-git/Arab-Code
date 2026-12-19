import { notFound,redirect } from "next/navigation";
import { oauthEnabled } from "../../../../lib/auth/oauth-provider";
export const dynamic="force-dynamic";
export default async function Page({params}:{params:Promise<{lang:string}>}) {
 if(!oauthEnabled())notFound();
 redirect(`/${(await params).lang}/settings/oauth-apps`);
}
