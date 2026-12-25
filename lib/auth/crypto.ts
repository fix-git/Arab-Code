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
// Derived purpose keys are recomputed (base64 decode + HMAC) on every call —
// index() alone runs several times per login/register request. Cache them,
// keyed by the raw env value so key rotation takes effect immediately.
let cachedAuthRaw: string | undefined;
const cachedAuthKeys = new Map<string, Buffer>();
function key(purpose: string) {
  const raw = process.env.ARAB_AUTH_KEY;
  if (raw !== cachedAuthRaw) {
    cachedAuthRaw = raw;
    cachedAuthKeys.clear();
  }
  let derived = cachedAuthKeys.get(purpose);
  if (!derived) {
    derived = deriveKey(purpose, raw);
    cachedAuthKeys.set(purpose, derived);
  }
  return derived;
}
let cachedPrevRaw: string | undefined;
let cachedPrevLoaded = false;
const cachedPrevKeys = new Map<string, Buffer | null>();
function cachedPreviousKey(purpose: string): Buffer | null {
  const raw = process.env.ARAB_AUTH_KEY_PREVIOUS;
  if (!cachedPrevLoaded || raw !== cachedPrevRaw) {
    cachedPrevLoaded = true;
    cachedPrevRaw = raw;
    cachedPrevKeys.clear();
  }
  if (!cachedPrevKeys.has(purpose)) {
    cachedPrevKeys.set(
      purpose,
      raw && Buffer.from(raw, "base64").length === 32
        ? deriveKey(purpose, raw)
        : null,
    );
  }
  return cachedPrevKeys.get(purpose) ?? null;
}
/** Previous master key during a rotation window (unset in steady state).
 * seal() always uses the current key; open()/verifyPassword() fall back to
 * the previous key so existing sealed rows and password hashes keep working
 * until they are naturally re-sealed/re-hashed. index() values are stored in
 * the DB and cannot be dual-read without a reindex — see the report. */
function previousKey(purpose: string): Buffer | null {
  return cachedPreviousKey(purpose);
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
  const target = expected ? Buffer.from(expected, "base64url") : Buffer.alloc(0);
  const wellFormed = version === "s1" && !!salt && target.length === 64;
  // Perform the same expensive work for unknown email addresses.
  const matches = async (pepperKey: Buffer | null) => {
    const derived = await derive(password, salt || random(), pepperKey);
    return wellFormed && timingSafeEqual(derived, target);
  };
  if (await matches(null)) return true;
  // Unknown/malformed hashes can never match under the previous pepper
  // either; skip the second expensive derivation.
  if (!wellFormed) return false;
  // Rotation window: hashes created under the previous pepper still verify.
  const prev = previousKey("password");
  return prev ? matches(prev) : false;
}
