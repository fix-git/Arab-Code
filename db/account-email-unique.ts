const keyFormat = /^[A-Za-z0-9_-]{43}$/;
const mailboxMatch = "((provider='email' AND subject_key=?) OR (provider IN ('google','github','vanitasx','discord','vercel') AND account_email_key=?))";
const pending = "provider IN ('google','github','vanitasx','discord','vercel') AND account_email_key IS NULL";
type Statement = {
  bind(...args: (string | number | null)[]): Statement;
  first(): Promise<Record<string, unknown> | null>;
  run(): Promise<unknown>;
};
type Sql = ((q: string, ...args: (string | number | null)[]) => Statement) & {
  batch?: (statements: Statement[]) => Promise<unknown>;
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
      WHERE users.id=keys.id AND users.profile_box=keys.profile AND ${pending}
        AND NOT EXISTS(SELECT 1 FROM users other WHERE other.id<>users.id AND (
          (other.provider='email' AND other.subject_key=keys.key) OR
          (other.provider IN ('google','github','vanitasx','discord','vercel') AND other.account_email_key=keys.key)
        ))`,
      JSON.stringify(cmd.rows)).run();
      return {ok:true};
  }
}

export async function createAccount(sql: Sql, cmd: Create) {
  const validKey = typeof cmd.emailKey === "string" && keyFormat.test(cmd.emailKey);
  const external = cmd.provider === "google" || cmd.provider === "github" || cmd.provider === "vanitasx" || cmd.provider === "discord" || cmd.provider === "vercel";
  if (external && !validKey) {
    // Legacy callers may authenticate an established provider subject, but
    // they cannot create an account or change its mailbox without a verified key.
    return sql("SELECT id FROM users WHERE provider=? AND subject_key=?",cmd.provider,cmd.subject).first();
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
  if (cmd.provider === "email" && cmd.subject !== key) return null;

  if (external) {
    // A provider subject is the stable login identity. A changed provider email
    // may update its own account only if no other Arab Code account owns it.
    const existing = await sql("SELECT id FROM users WHERE provider=? AND subject_key=?",
      cmd.provider,cmd.subject).first() as {id:string}|null;
    if (existing) {
      const collision = await sql(`SELECT 1 AS taken FROM users
        WHERE ${mailboxMatch} AND id<>?`, key,key,existing.id).first();
      if (collision) return {reason:"email_taken"};
      const updated = await sql(`UPDATE users SET account_email_key=?,profile_box=?,email_verified=?
        WHERE id=? AND provider=? AND subject_key=?
          AND NOT EXISTS(SELECT 1 FROM users WHERE ${mailboxMatch} AND id<>?)
        RETURNING id`,
        key,cmd.profile,cmd.verified,existing.id,cmd.provider,cmd.subject,
        key,key,existing.id).first();
      return updated ?? {reason:"email_taken"};
    }
  }

  // The expression unique index is the final race-safe guard across email and
  // every OAuth provider. The guarded insert also returns a useful conflict
  // reason without revealing which account owns the mailbox.
  const insert = sql(`INSERT INTO users(id,provider,subject_key,username_key,profile_box,password_hash,email_verified,account_email_key)
    SELECT ?,?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM users WHERE ${mailboxMatch})
    AND NOT EXISTS(SELECT 1 FROM users WHERE ${pending})
    ON CONFLICT DO NOTHING RETURNING id`,
    cmd.id,cmd.provider,cmd.subject,cmd.username,cmd.profile,cmd.password,cmd.verified,
    external ? key : null,key,key);

  let row: {id:string}|null = null;
  if (external && sql.batch) {
    // Production D1's historical users CHECK constraint predates Discord,
    // VanitasX and Vercel. D1 supports this PRAGMA inside one atomic batch.
    // Keep the bypass scoped to this single INSERT and immediately restore it.
    const results = await sql.batch([
      sql("PRAGMA ignore_check_constraints=ON"),
      insert,
      sql("PRAGMA ignore_check_constraints=OFF"),
    ]) as {results?:unknown[]}[];
    row = (results?.[1]?.results?.[0] as {id:string}|undefined) ?? null;
  } else {
    row = await insert.first() as {id:string}|null;
  }
  if (row) return row;

  const state = await accountEmailRegistry(sql,{op:"accountEmailTaken",key}) as {taken:number;pending:number}|null;
  return state?.taken ? { reason: "email_taken" } : state?.pending ? { reason: "index_pending" } : null;
}
