const keyFormat = /^[A-Za-z0-9_-]{43}$/;
const mailboxMatch = "((provider='email' AND subject_key=?) OR (provider IN ('google','github') AND account_email_key=?))";
const pending = "provider IN ('google','github') AND account_email_key IS NULL";
type Sql = (q: string, ...args: (string | number | null)[]) => {
  first(): Promise<unknown>;
  run(): Promise<unknown>;
};
type Create = {
  id: string;
  provider: "email" | "google" | "github" | "vanitasx" | "discord" | "vercel";
  subject: string;
  username: string | null;
  password: string | null;
  profile: string;
  verified: number;
  emailKey?: string;
};
type Backfill = {id:string;profile:string;key:string};
export type EmailRegistryCommand =
  | { op: "accountEmailTaken"; key: string }
  | { op: "accountEmailBackfillList" }
  | { op: "accountEmailBackfillSet"; rows: Backfill[] };

export async function accountEmailRegistry(sql: Sql, cmd: EmailRegistryCommand) {
  switch (cmd.op) {
    case "accountEmailTaken":
      if (!keyFormat.test(cmd.key)) return null;
      return sql(`SELECT EXISTS(SELECT 1 FROM users WHERE ${mailboxMatch}) AS taken,
        EXISTS(SELECT 1 FROM users WHERE ${pending}) AS pending`, cmd.key, cmd.key).first();
    case "accountEmailBackfillList": {
      const result = await sql(`SELECT id,profile_box FROM users WHERE ${pending} ORDER BY id LIMIT 24`).run() as { results: unknown[] };
      return result.results;
    }
    case "accountEmailBackfillSet":
      if (!Array.isArray(cmd.rows) || cmd.rows.length > 24 ||
        !cmd.rows.every(row => row && typeof row.key === "string" && keyFormat.test(row.key) &&
          typeof row.id === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(row.id) &&
          typeof row.profile === "string" && row.profile.length <= 3000)) return null;
      await sql(`WITH keys AS (
        SELECT json_extract(value,'$.id') AS id,json_extract(value,'$.profile') AS profile,
          json_extract(value,'$.key') AS key FROM json_each(?)
      ) UPDATE users SET account_email_key=keys.key FROM keys
      WHERE users.id=keys.id AND users.profile_box=keys.profile AND ${pending}`,
      JSON.stringify(cmd.rows)).run();
      return {ok:true};
  }
}

export async function createAccount(sql: Sql, cmd: Create) {
  const validKey = typeof cmd.emailKey === "string" && keyFormat.test(cmd.emailKey);
  const external = cmd.provider === "google" || cmd.provider === "github" || cmd.provider === "vanitasx" || cmd.provider === "discord" || cmd.provider === "vercel";
  if (external && !validKey) {
    // Rollout compatibility for callers on the old app release: an established
    // identity can still sign in, but cannot create or change a mailbox.
    return sql("SELECT id FROM users WHERE COALESCE(provider_hint,provider)=? AND subject_key=?",cmd.provider,cmd.subject).first();
  }
  if (!validKey) {
    // Non-human worker accounts have no mailbox or usable password.
    if (cmd.emailKey !== undefined || cmd.provider !== "email" || cmd.verified !== 0 ||
        cmd.password !== "disabled" || !/^agent:(glm|laguna|qwen|minimax)$/.test(cmd.id)) return null;
    return sql(`INSERT INTO users(id,provider,subject_key,username_key,profile_box,password_hash,email_verified)
      VALUES(?,?,?,?,?,?,?) ON CONFLICT DO NOTHING RETURNING id`,
      cmd.id,cmd.provider,cmd.subject,cmd.username,cmd.profile,cmd.password,cmd.verified).first();
  }
  const key = cmd.emailKey!;
  // The deployed D1 constraint permits only email/google/github in provider.
  // Store newer OAuth identities in provider_hint while retaining a compatible base value.
  const storedProvider = cmd.provider === "discord" || cmd.provider === "vanitasx" || cmd.provider === "vercel" ? "github" : cmd.provider;
  const providerHint = storedProvider === cmd.provider ? null : cmd.provider;
  if (cmd.provider === "email" && cmd.subject !== key) return null;
  if (external) {
    // Returning accounts are authenticated by the immutable provider subject.
    // The mailbox is never used to bind identities or to merge legacy rows.
    // A returning identity may refresh its mailbox only to a key no other
    // account owns; otherwise the insert guard below reports email_taken.
    const existing = await sql(`UPDATE users SET account_email_key=?,profile_box=?,email_verified=?
      WHERE COALESCE(provider_hint,provider)=? AND subject_key=?
      AND (account_email_key=? OR NOT EXISTS(SELECT 1 FROM users other WHERE other.id<>users.id
        AND ((other.provider='email' AND other.subject_key=?) OR (other.provider IN ('google','github') AND other.account_email_key=?))))
      RETURNING id`,
      key,cmd.profile,cmd.verified,cmd.provider,cmd.subject,key,key,key).first();
    if (existing) return existing;
  }
  // Selection and insertion execute as one D1 write, so concurrent registrations
  // cannot both pass the same-email guard. New signups fail closed until historic
  // provider mailboxes have been indexed.
  const row = await sql(`INSERT INTO users(id,provider,provider_hint,subject_key,username_key,profile_box,password_hash,email_verified,account_email_key)
    SELECT ?,?,?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM users WHERE ${mailboxMatch})
    AND NOT EXISTS(SELECT 1 FROM users WHERE ${pending})
    ON CONFLICT DO NOTHING RETURNING id`,
    cmd.id,storedProvider,providerHint,cmd.subject,cmd.username,cmd.profile,cmd.password,cmd.verified,
    external ? key : null,key,key).first();
  if (row) return row;
  if (external) {
    // Same subject could have completed a concurrent callback.
    const existing = await sql("SELECT id FROM users WHERE COALESCE(provider_hint,provider)=? AND subject_key=?",cmd.provider,cmd.subject).first();
    if (existing) return existing;
  }
  const state = await accountEmailRegistry(sql,{op:"accountEmailTaken",key}) as {taken:number;pending:number};
  return state.taken ? { reason: "email_taken" } : state.pending ? { reason: "index_pending" } : null;
}
