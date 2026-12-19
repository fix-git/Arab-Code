// Deployment-mode helpers (pure, env-driven so they stay unit-testable).
// Production on Vercel is the only mode where security-critical behaviour is
// forced regardless of optional flags; local `next start` keeps the legacy
// behaviour so the fixture test-suite keeps working.

export function isVercelProduction(): boolean {
  return process.env.VERCEL_ENV === "production";
}

/** Email verification cannot be disabled in Vercel production. */
export function emailVerificationRequired(): boolean {
  return (
    isVercelProduction() ||
    process.env.ARAB_REQUIRE_EMAIL_VERIFY === "1" ||
    process.env.ARAB_EMAIL_VERIFY === "1"
  );
}

export function turnstileConfigured(): boolean {
  return !!process.env.TURNSTILE_SECRET_KEY?.trim();
}

/** Names (never values) of production settings that are missing. */
export function productionConfigIssues(): string[] {
  if (!isVercelProduction()) return [];
  const issues: string[] = [];
  if (!process.env.ARAB_RESEND_API_KEY?.trim()) issues.push("ARAB_RESEND_API_KEY");
  if (!turnstileConfigured()) issues.push("TURNSTILE_SECRET_KEY(+NEXT_PUBLIC_TURNSTILE_SITE_KEY)");
  if (!process.env.ARAB_ADMIN_OWNER_EMAIL?.trim()) issues.push("ARAB_ADMIN_OWNER_EMAIL");
  return issues;
}
