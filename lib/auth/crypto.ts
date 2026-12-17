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

function key(purpose: string) {
  const secret = Buffer.from(process.env.ARAB_AUTH_KEY ?? "", "base64");
  if (secret.length !== 32) throw new Error("Missing application key");
  return createHmac("sha256", secret)
    .update("Arab code:v1:" + purpose)
    .digest();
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
export function open<T>(purpose: string, box: string): T {
  const data = Buffer.from(box, "base64url"),
    d = createDecipheriv("aes-256-gcm", key(purpose), data.subarray(0, 12));
  d.setAuthTag(data.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([d.update(data.subarray(28)), d.final()]).toString("utf8"),
  ) as T;
}
function derive(password: string, salt: string) {
  const peppered = index("password", password);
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
  const derived = await derive(password, salt || random());
  const target = expected
    ? Buffer.from(expected, "base64url")
    : Buffer.alloc(64);
  return (
    target.length === derived.length &&
    timingSafeEqual(derived, target) &&
    version === "s1"
  );
}
