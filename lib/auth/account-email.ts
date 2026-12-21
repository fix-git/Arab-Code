import "server-only";
import { index, open } from "./crypto";
import { store } from "./store";
import type { Command } from "../../db/worker";

export const emailKey = (email: string) => index("email", email.trim().normalize("NFC").toLowerCase());

async function backfillBatch() {
  const rows = await store<Array<{id:string;profile_box:string}>>({op:"accountEmailBackfillList"});
  if (!Array.isArray(rows)) throw Error("Account email registry unavailable");
  const updates = rows.map(({id,profile_box}) => {
    const {email} = open<{email?:unknown}>("profile", profile_box);
    if (typeof email !== "string" || !email.trim().includes("@")) throw Error("Account email registry unavailable");
    return {id,profile:profile_box,key:emailKey(email)};
  });
  const applied = await store<{ok:true}|null>({op:"accountEmailBackfillSet",rows:updates});
  if (!applied?.ok) throw Error("Account email registry unavailable");
}

export async function accountEmailTaken(key: string) {
  for (let n=0;n<4;n++) {
    const check = await store<{taken:number;pending:number}|null>({op:"accountEmailTaken",key});
    if (check?.taken === 1) return true;
    if (check?.taken === 0 && check.pending === 0) return false;
    if (check?.pending !== 1 || n === 3) break;
    await backfillBatch();
  }
  throw Error("Account email registry not ready");
}

type Create = Extract<Command,{op:"create"}> & {emailKey:string};
type Result = {id:string} | {reason:"email_taken"|"index_pending"} | null;
export async function registerAccount(cmd: Create): Promise<Result> {
  const result = await store<Result>(cmd);
  if (!result || !("reason" in result) || result.reason !== "index_pending") return result;
  await accountEmailTaken(cmd.emailKey);
  return store<Result>(cmd);
}
