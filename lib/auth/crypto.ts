import "server-only";
import {
  createHmac,
  createHash,
  randomBytes,
  createCipheriv,
  createDecipheriv,
  scrypt,
  timingSafeEqual,
} from "node:crypto";

function deriveKey(purpose: string, raw: string | undefined) {
  const secret = Buffer.from(raw ?? "", "base64");
  if (secret.length !== 32) throw new Error("Missing application key");
  return createHmac("sha256", secret)
    .update("Arab code:v1:" + purpose)
    .digest();
}
function key(purpose: string) {
  return deriveKey(purpose, process.env.ARAB_AUTH_KEY);
}
/** Previous master key during a rotation window (unset in steady state).
 * seal() always uses the current key; open()/verifyPassword() fall back to
 * the previous key so existing sealed rows and password hashes keep working
 * until they are naturally re-sealed/re-hashed. index() values are stored in
 * the DB and cannot be dual-read without a reindex — see the report. */
function previousKey(purpose: string): Buffer | null {
  const raw = process.env.ARAB_AUTH_KEY_PREVIOUS;
  if (!raw || Buffer.from(raw, "base64").length !== 32) return null;
  return deriveKey(purpose, raw);
}
export function index(purpose: string, value: string) {
  return createHmac("sha256", key(purpose)).update(value).digest("base64url");
}
export function digest(value: string) {
  return createHash("sha256").update(value).digest("base64url");
}
export function random() {
  return randomBytes(32).toString("base64url");
}
export function seal(purpose: string, data: unknown) {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", key(purpose), iv);
  const encrypted = Buffer.concat([
    c.update(JSON.stringify(data), "utf8"),
    c.final(),
  ]);
  return Buffer.concat([iv, c.getAuthTag(), encrypted]).toString("base64url");
}
function openWith<T>(purpose: string, box: string, k: Buffer): T {
  const data = Buffer.from(box, "base64url"),
    d = createDecipheriv("aes-256-gcm", k, data.subarray(0, 12));
  d.setAuthTag(data.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([d.update(data.subarray(28)), d.final()]).toString("utf8"),
  ) as T;
}
export function open<T>(purpose: string, box: string): T {
  try {
    return openWith(purpose, box, key(purpose));
  } catch (err) {
    const prev = previousKey(purpose);
    if (!prev) throw err;
    return openWith(purpose, box, prev);
  }
}
function derive(password: string, salt: string, pepperKey: Buffer | null = null) {
  const peppered = pepperKey
    ? createHmac("sha256", pepperKey).update(password).digest("base64url")
    : index("password", password);
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(
      peppered,
      salt,
      64,
      { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (err, k) => (err ? reject(err) : resolve(k)),
    ),
  );
}
export async function passwordHash(password: string) {
  const salt = random();
  return [
    "s1",
    salt,
    (await derive(password, salt)).toString("base64url"),
  ].join(".");
}
export async function verifyPassword(password: string, hash?: string) {
  const [version, salt, expected] = (hash || "").split(".");
  // Perform the same expensive work for unknown email addresses.
  const matches = async (pepperKey: Buffer | null) => {
    const derived = await derive(password, salt || random(), pepperKey);
    const target = expected
      ? Buffer.from(expected, "base64url")
      : Buffer.alloc(64);
    return (
      target.length === derived.length &&
      timingSafeEqual(derived, target) &&
      version === "s1"
    );
  };
  if (await matches(null)) return true;
  // Rotation window: hashes created under the previous pepper still verify.
  const prev = previousKey("password");
  return prev ? matches(prev) : false;
}
