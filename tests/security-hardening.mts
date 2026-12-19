// Regression unit checks for the security-hardening change-set.
// Run directly: node tests/security-hardening.mts  (no server needed)
import assert from "node:assert/strict";
import { isWeakPassword } from "../lib/auth/password-policy.ts";
import { emailVerificationRequired, productionConfigIssues } from "../lib/security-config.ts";
import { securityEvent } from "../lib/security-log.ts";

// --- password policy -------------------------------------------------------
assert.equal(isWeakPassword("passwordpassword"), true, "denylist hit");
assert.equal(isWeakPassword("AAAAAAAAAAAAAAA"), true, "single repeated char");
assert.equal(isWeakPassword("abababababababab"), true, "repeated block");
assert.equal(isWeakPassword("abcdefghijklmnop"), true, "long ascending sequence");
assert.equal(isWeakPassword("123456123456123"), true, "denylisted numeric");
assert.equal(
  isWeakPassword("Tr7-xQ9mZ2wP8vK4!", "someone@example.invalid"),
  false,
  "strong password passes",
);
// Fixture passwords used across the existing suites must keep passing.
assert.equal(isWeakPassword("Old-Fixture-Password-2026!"), false);
assert.equal(isWeakPassword("New-Fixture-Password-2026!"), false);
// Password containing the email local-part is rejected.
assert.equal(isWeakPassword("zz-recoverablefixture-99", "recoverable-fixture@example.invalid"), true);

// --- production email-verification mandate --------------------------------
delete process.env.VERCEL_ENV;
delete process.env.ARAB_EMAIL_VERIFY;
delete process.env.ARAB_REQUIRE_EMAIL_VERIFY;
assert.equal(emailVerificationRequired(), false, "dev default off");
process.env.ARAB_EMAIL_VERIFY = "1";
assert.equal(emailVerificationRequired(), true, "explicit flag on");
delete process.env.ARAB_EMAIL_VERIFY;
process.env.VERCEL_ENV = "production";
assert.equal(emailVerificationRequired(), true, "production forces verification");
process.env.ARAB_EMAIL_VERIFY = "0";
assert.equal(emailVerificationRequired(), true, "production cannot be opted out");
assert.ok(productionConfigIssues().includes("ARAB_RESEND_API_KEY"));
delete process.env.VERCEL_ENV;
delete process.env.ARAB_EMAIL_VERIFY;

// --- structured security log drops secret-shaped fields -------------------
const seen: string[] = [];
const original = console.warn;
console.warn = (m: unknown) => {
  seen.push(String(m));
};
try {
  securityEvent("test_event", { action: "login", password: "hunter2", token: "abc", op: "lookup" });
} finally {
  console.warn = original;
}
assert.equal(seen.length, 1);
assert.ok(!seen[0].includes("hunter2") && !seen[0].includes("abc"), "secrets never logged");
assert.ok(seen[0].includes("test_event") && seen[0].includes("lookup"));

console.log("PASS security-hardening unit checks (password policy, prod mandate, log redaction)");
