// Local-only weak-password screening: no password (or reversible transform
// of it) ever leaves the server. A curated denylist of ubiquitous passwords
// plus structural checks (repeats, sequences). This complements — does not
// replace — the 15-character minimum enforced by callers.
const COMMON = new Set(
  [
    "password", "password123", "123456789012345", "1234567890", "qwertyuiop123456",
    "adminadminadmin", "letmeinletmein1", "welcome1234567", "iloveyou123456",
    "football1234567", "baseball123456", "dragon12345678", "monkey12345678",
    "sunshine123456", "master12345678", "shadow12345678", "superman123456",
    "michael1234567", "jennifer123456", "111111111111111", "000000000000000",
    "aaaaaaaaaaaaaaa", "abc123abc123abc", "passwordpassword", "changeme123456",
    "defaultpassword", "arabcode1234567", "arabcodearabcode", "egyptegypt1234",
    "123456123456123", "qazwsxedcqazwsx", "starwars1234567", "trustno11234567",
    "hellohellohello", "worldworldworld", "testtesttest12", "demo12345678901",
    "freepassword123", "online123456789", "computer1234567", "internet123456",
    "soccer123456789", "hockey123456789", "killer123456789", "george123456789",
    "charlie12345678", "andrew123456789", "jessica12345678", "pepper123456789",
    "1111111111111111", "123123123123123", "121212121212121", "112233445566778",
    "qwerty1234567890", "1qaz2wsx3edc4rfv", "zxcvbnm123456789", "asdfghjkl12345",
  ].map((w) => w.toLowerCase()),
);

function repeatedRun(pw: string): boolean {
  // Same character repeated, or a short block repeated to fill the password.
  if (/^(.)\1+$/.test(pw)) return true;
  for (const size of [2, 3, 4, 5]) {
    const block = pw.slice(0, size);
    if (block && block.repeat(Math.ceil(pw.length / size)).slice(0, pw.length) === pw) return true;
  }
  return false;
}

function sequenceRun(pw: string): boolean {
  // Long ascending/descending runs over code points (1234…, abcd…, …zyxw).
  const pts = Array.from(pw).map((c) => c.codePointAt(0) ?? 0);
  let run = 1;
  let dir = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = pts[i] - pts[i - 1];
    if (Math.abs(d) === 1 && (d === dir || dir === 0)) {
      dir = d;
      if (++run >= 10) return true;
    } else {
      run = 1;
      dir = 0;
    }
  }
  return false;
}

/** True when the password must be rejected as too weak/common. */
export function isWeakPassword(password: string, email?: string): boolean {
  const lower = password.toLowerCase();
  if (COMMON.has(lower)) return true;
  if (COMMON.has(lower.split("").reverse().join(""))) return true;
  if (repeatedRun(password)) return true;
  if (sequenceRun(password)) return true;
  if (email) {
    const local = email.split("@")[0]?.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (local && local.length >= 4 && lower.replace(/[^a-z0-9]/g, "").includes(local)) return true;
  }
  return false;
}
