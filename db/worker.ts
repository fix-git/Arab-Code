// The Worker accepts only short-lived signed commands, never arbitrary SQL.
type Statement = {
  bind(...args: (string | number | null)[]): Statement;
  first(): Promise<Record<string, unknown> | null>;
  run(): Promise<unknown>;
};
type Bindings = {
  DB: {
    prepare(sql: string): Statement;
    batch(sql: Statement[]): Promise<unknown>;
  };
  VERIFY_KEY: string;
};
export type Command =
  | { op: "limit"; bucket: string; seconds: number }
  | { op: "lookup"; key: string }
  | {
      op: "create";
      id: string;
      provider: "google" | "github" | "email";
      subject: string;
      username: string | null;
      profile: string;
      password: string | null;
      verified: number;
    }
  | { op: "issue"; id: string; hash: string; previous: string }
  | { op: "session" | "revoke"; hash: string };

const decode = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const response = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
async function run(db: Bindings["DB"], cmd: Command) {
  const sql = (q: string, ...args: (string | number | null)[]) =>
    db.prepare(q).bind(...args);
  switch (cmd.op) {
    case "limit": {
      const row = await sql(
        `INSERT INTO request_limits(bucket,hits,expires_at) VALUES(?,1,unixepoch()+?)
      ON CONFLICT(bucket) DO UPDATE SET
      hits=CASE WHEN expires_at<=unixepoch() THEN 1 ELSE hits+1 END,
      expires_at=CASE WHEN expires_at<=unixepoch() THEN excluded.expires_at ELSE expires_at END
      RETURNING hits`,
        cmd.bucket,
        cmd.seconds,
      ).first();
      if (row?.hits === 1) {
        await db.batch([
          db.prepare(
            "DELETE FROM request_limits WHERE bucket IN (SELECT bucket FROM request_limits WHERE expires_at<=unixepoch() LIMIT 100)",
          ),
          db.prepare(
            "DELETE FROM sessions WHERE token_hash IN (SELECT token_hash FROM sessions WHERE expires_at<=unixepoch() LIMIT 100)",
          ),
        ]);
      }
      return row;
    }
    case "lookup":
      return sql(
        "SELECT id,password_hash FROM users WHERE provider='email' AND (subject_key=? OR username_key=?)",
        cmd.key,
        cmd.key,
      ).first();
    case "create": {
      const insert = `INSERT INTO users(id,provider,subject_key,username_key,profile_box,password_hash,email_verified)
      VALUES(?,?,?,?,?,?,?)`;
      // Never match two providers by email. Returning users are identified by the immutable provider id.
      const conflict =
        cmd.provider === "email"
          ? " ON CONFLICT DO NOTHING"
          : " ON CONFLICT(subject_key) DO UPDATE SET profile_box=excluded.profile_box,email_verified=excluded.email_verified WHERE users.provider=excluded.provider";
      return sql(
        insert + conflict + " RETURNING id",
        cmd.id,
        cmd.provider,
        cmd.subject,
        cmd.username,
        cmd.profile,
        cmd.password,
        cmd.verified,
      ).first();
    }
    case "issue":
      await db.batch([
        sql("DELETE FROM sessions WHERE token_hash=?", cmd.previous),
        sql(
          "INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,unixepoch()+604800)",
          cmd.hash,
          cmd.id,
        ),
      ]);
      return { ok: true };
    case "session":
      return sql(
        `SELECT users.id,provider,profile_box,email_verified FROM sessions
     JOIN users ON users.id=sessions.user_id WHERE token_hash=? AND expires_at>unixepoch()`,
        cmd.hash,
      ).first();
    case "revoke":
      await sql("DELETE FROM sessions WHERE token_hash=?", cmd.hash).run();
      return { ok: true };
    default:
      throw new Error("Unknown operation");
  }
}
export default {
  async fetch(request: Request, env: Bindings) {
    if (
      request.method !== "POST" ||
      new URL(request.url).pathname !== "/v1" ||
      !env.VERIFY_KEY
    )
      return response(null, 404);
    const length = Number(request.headers.get("content-length"));
    if (!(length > 0 && length <= 8192)) return response(null, 413);
    const signature = request.headers.get("x-signature");
    const time = request.headers.get("x-time");
    if (
      !signature ||
      !time ||
      !/^\d{13}$/.test(time) ||
      Math.abs(Date.now() - Number(time)) > 30000
    )
      return response(null, 403);
    try {
      const text = await request.text();
      const key = await crypto.subtle.importKey(
        "spki",
        decode(env.VERIFY_KEY),
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["verify"],
      );
      if (
        !(await crypto.subtle.verify(
          { name: "ECDSA", hash: "SHA-256" },
          key,
          decode(signature),
          new TextEncoder().encode(time + "." + text),
        ))
      )
        return response(null, 403);
      return response(await run(env.DB, JSON.parse(text)));
    } catch {
      return response(null, 500);
    }
  },
};
