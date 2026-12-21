# Arab code authentication

## Routes and language

The Arabic and English pages live under `/ar` and `/en`. An explicit prefix sets the language. The homepage language switch preserves the path, query and fragment. Visits to `/`, `/login` and `/account` use the last language cookie, defaulting to Arabic. Login inherits the homepage theme.

## Production setup

- Next.js serves pages and authentication from `https://arabcode.bmg-inc.web.id`. Keep the canonical hostname in `lib/site.ts` in sync with both OAuth apps.
- In Cloudflare DNS, keep the `arabcode` CNAME set to the target recommended by the Vercel project `arab-code` in DNS-only mode. Preserve the domain verification TXT records. Traffic goes directly to Vercel. Rate limiting uses the client address supplied by Vercel for direct traffic.
- The optional Pages gateway in `edge/gateway.ts` requires a matching production-only `ARAB_EDGE_KEY` on Pages and Vercel. Its signed address override is validated in `lib/gateway.ts`. If you deploy the gateway separately, build it for the same public hostname before routing traffic to it.
- In Cloudflare, apply `db/schema.sql` to D1 database `arab-code-users`. Deploy `db/worker.ts` as the module worker `arab-code-store` with the D1 binding `DB` and base64 DER SPKI P-256 public key in `VERIFY_KEY`. The Worker accepts signed commands at the address in `lib/auth/store.ts`. It has no general SQL endpoint. Changes to this Worker require a separate Cloudflare deployment.
- Set production-only Vercel secrets `ARAB_DB_SIGNING_KEY` (matching base64 DER PKCS8 P-256 private key) and `ARAB_AUTH_KEY` (32 random bytes encoded as base64). Never expose these values to the client, a preview deployment, or logs. Keep a secure recovery copy when provisioning keys. Losing or blindly replacing the application key breaks existing profiles, password verification and identity lookups. Plan a migration before rotation.
- For Google, register a Web application with redirect URI `https://arabcode.bmg-inc.web.id/api/auth/callback/google`. Configure `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in Vercel.
- For GitHub, register an OAuth App with callback URL `https://arabcode.bmg-inc.web.id/api/auth/callback/github`. Configure `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`. Redeploy production after changing environment variables. Keep secrets sensitive.
- For VanitasX, register a confidential OAuth app at `https://vanitasx.com/en/platform/oauth-apps` with redirect URI `https://arabcode.bmg-inc.web.id/api/auth/callback/vanitasx` (scopes `profile email`). Configure `VANITASX_CLIENT_ID` and `VANITASX_CLIENT_SECRET`. **Before enabling it**, apply `db/vanitasx-provider.sql` to D1 (widens the `users.provider` CHECK; the app degrades safely while the variables are unset). Identity is read from `GET https://vanitasx.com/api/v1/oauth/userinfo` (fallback `/api/v1/auth/me`) with the exchanged access token; a clearly unverified email is rejected.

## Identity and sessions

Registration by email accepts a username and a password of at least 15 characters. With Resend activation enabled, possession of the email is verified before account creation. Legacy registrations without verification do not qualify for staff access. Google and GitHub use verified provider emails and stable provider IDs. New accounts are blocked if their normalized email belongs to an existing account, regardless of signup method. Returning OAuth users still sign in through the original provider and stable provider ID; accounts are not linked, merged, or deleted. Before promoting the Worker apply db/account-email-unique.sql. New registrations wait for the bounded on-demand indexing of legacy Google/GitHub mailboxes; only the app opens encrypted profiles, and D1 keeps keyed lookups, not plaintext addresses. Older app versions cannot create human accounts on the new Worker. OAuth access tokens are discarded.

Profiles use AES-256-GCM, identity indexes use keyed hashes, and passwords use salted, peppered scrypt. Session cookies are host-only, Secure, HttpOnly and SameSite=Lax. Only hashes of session tokens are persisted. Sessions expire after seven days and logout revokes the current token. Rate limits use keyed identifiers and signed Cloudflare client addresses or Vercel-provided IP addresses. Keep traffic behind Vercel or adapt the trusted IP source before moving hosts.

## Private moderation and display badges

Apply `db/moderation-access.sql` to existing D1 databases before releasing the Worker and the web app. In Vercel Production configure the server-only sensitive variable `ARAB_ADMIN_OWNER_EMAIL`; do not commit the email or give this variable a `NEXT_PUBLIC_` prefix. The configured owner signs in with the matching activated email account, or gets a fresh Google OAuth session with the exact verified Gmail address. A prior Google session does not gain access retroactively. GitHub and unverified email registrations cannot claim ownership.

Only the owner can grant or remove moderator access. Moderators can change members' display badges but cannot edit staff permissions or badges. Privileges and badges are independent; no public role marks are added and no withdrawn badge or staff settings are imported. Display badges are not proof that a login email is verified. The official `@arabcode` page has no login or staff role. Its badge is owner-only and stored independently; apply `db/official-team-verification.sql` before releasing the Worker. After building, start the isolated fixture with `ARAB_ADMIN_OWNER_EMAIL=qa@example.invalid node --import ./tests/fixtures.mts node_modules/next/dist/bin/next start --hostname 127.0.0.1 --port 3305`, then run `node tests/moderation-access.mts`.

## Isolated integration tests

Use Node.js 24 with a clean environment. Run `npm ci`, `npm run typecheck`, `npm run build` `npm run test:auth` and `node tests/domain.mts`. The tests use port 3281 on loopback, ephemeral keys, an in-memory SQLite adapter running the Worker, and simulated provider endpoints. They cover both languages, email registration and login, session rotation, revocation, rate limits, OAuth state, PKCE and provider separation. Test both real callbacks after provisioning the OAuth applications.

## Resend email verification

The app renders its branded activation email in `lib/auth/account-mail.ts` and sends it from `accounts@mail.arabcode.bmg-inc.web.id` via Resend. Verify that sending subdomain and leave link tracking off so activation links stay on the canonical site. Set a sending-only `ARAB_RESEND_API_KEY` for Vercel Production, then set `ARAB_EMAIL_VERIFY=1` and redeploy. Never paste credentials into source or chat.

**Production mandate (security hardening):** on Vercel Production (`VERCEL_ENV=production`) email verification is always required and cannot be disabled via environment flags (`lib/security-config.ts`). New email signups never receive a session before activation. Legacy unverified email accounts keep all their data but no longer receive a full session: a correct-password sign-in emails a re-verification link (sealed token bound to their current password hash, throttled 3/15 min per account); confirming flips the existing row to `email_verified=1`. Outside production, unset flag keeps the legacy local behaviour for the fixture suites. Duplicate-email registration now returns the same `202 {verifyEmail:true}` shape as a fresh signup (anti-enumeration); taken usernames (public handles) still return `username_taken`.

Bot protection: set `TURNSTILE_SECRET_KEY` (server) **and** `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (client build) together to enforce Cloudflare Turnstile on registration and password-reset requests; with only one set, protected requests fail closed. Key rotation: set `ARAB_AUTH_KEY` to the new 32-byte key and `ARAB_AUTH_KEY_PREVIOUS` to the old one — sealed data and password hashes still verify under the previous key and are re-sealed/re-hashed on next write; remove the previous key once traffic has rolled. DB identity indexes (`index()` values) are keyed by the current master and need a reindex migration if the master is rotated (see `SECURITY_REMEDIATION_REPORT.md`).

A new email signup only creates an account after the recipient opens the 30-minute link and enters the original signup password. The link carries an authenticated encrypted token in the URL fragment. GET does not activate accounts; the same-origin confirmation POST records a verified account using the existing atomic identity check.


## Profile media storage

New avatars and covers use a private Supabase Storage bucket (`profile-media`), not a binary column in D1. The existing account/profile database keeps the current display reference and upload/removal coordination only. The profile image endpoint serves referenced assets without long-lived caching.

Apply `db/supabase-profile-media.sql` to existing D1 deployments before releasing the Worker or the frontend. On a fresh Supabase project, create a private bucket named `profile-media` with WebP as the only allowed MIME type and a 512 KiB object limit. With the bundled `supabase/profile-media/index.js` gateway, replace the digest placeholder in the deployed copy with the SHA-256 digest of a random 32-byte base64url token. Put the gateway URL and the token in **Production-only server variables** `SUPABASE_MEDIA_GATEWAY_URL` and `SUPABASE_MEDIA_GATEWAY_KEY`. Never commit the token. The gateway validates its integration token before accessing the private bucket. The direct Storage client alternative uses server-only `SUPABASE_URL` and `SUPABASE_SECRET_KEY`.

Use the Storage API to delete file objects, not SQL against storage metadata. Keep legacy ImgBB deletion capabilities until their associated files can be removed; a legacy host failure is not a successful deletion.

## Administration and service email

Apply `db/safety-moderation.sql` on existing D1 databases before deploying the Worker and web app. Review-before-publication is off by default. Enabling it holds requested publications and new public comments; disabling it does not release the existing review queue. Bans revoke active sessions and expire automatically if temporary. Staff notes are private and separate from email.

Only the owner can preview and confirm service email from the admin interface. Preview returns no recipient addresses and expires after 15 minutes; a changed audience requires a fresh preview. Urgent service notices use `alerts@mail.arabcode.bmg-inc.web.id` on the existing verified Resend subdomain. The alerts and account senders do not receive replies and do not set Reply-To; their emails direct people to send a new message to `support@mail.arabcode.bmg-inc.web.id`. Additional verified senders can be configured server-side with `ARAB_ADMIN_MAIL_SENDERS` (JSON array with id, label and from); never put an unverified domain here. Bulk is for essential service messages, to verified addresses only, with 100 unique recipients per batch. This is not a marketing or mailing-list feature. Delivery quotas still apply, and accepted sends are not proof of delivery.

Set `ARAB_AGENT_MODERATION=1` to enable bounded agent triage of new public posts and comments using the existing models. Agents emit fixed report categories only; they cannot ban, hide or delete. Private drafts, code files, account emails and private messages are not sent to models for screening.

### Admin workspace extensions

Apply `db/admin-audit.sql`, `db/appeals.sql`, `db/featured-works.sql`, and
`db/platform-health.sql` to the store before deploying the matching Worker and app.
They are additive. The appeal migration backfills currently active moderation
actions without reversing them.

- Account dossiers show published or moderated works (not ordinary drafts),
  relevant reports, authorized warnings, and recent account decisions.
- The Staff decision log starts at rollout and records the actor and action,
  not private warning text, appeal text, email addresses or session tokens.
- `/[lang]/appeals` requires sign-in. A banned user can authenticate for a
  restricted, short-lived appeal credential that grants no ordinary session.
  Staff decisions and replies stay private. Reconsideration does not itself
  restore content or account access.
- Explore only features works that are currently eligible; rank and expiry
  are enforced by the Worker. Expired entries do not reserve a rank.
- Platform health is owner-only and reports recent aggregate observations,
  not synthetic checks, inbox delivery, or a guarantee of uptime.

The owner-only Database tab exposes a read-only D1 connection and schema
presence check. It does not expose member records, schema SQL, credentials,
arbitrary queries or mutation tools; it does not validate backups or row
integrity. Staff overview analytics expose aggregate counts only. Its history
uses seven UTC calendar dates and counts only the latest update of each work
that is currently public, not a publication-event log.


### Password recovery
Apply `db/password-reset.sql` before deploying the Worker and app. Signup still uses a 30-minute activation link, and password recovery sends a separate bilingual message with an eight-digit, ten-minute code. Both use the verified account sender. Recovery only applies to verified native email/password accounts; Google and GitHub sign-in are recovered at those providers. No Resend template or new credentials are required for recovery beyond the existing sender and email API key. A successful reset invalidates existing sessions and requires a fresh login.

The reset form uses a 60-second resend timer. The Worker enforces the same minimum interval and the API retains the separate 15-minute request limits. Deploy the compatible Worker before promoting the form. No new schema changes are needed. Provider timeouts and short transient failures get one retry with the same idempotency key. Look for `service=recovery_email` events with the outcome and status, without recipient addresses or codes. An accepted message still needs a provider delivery event to confirm receipt by the destination mail server. The generic public response does not confirm an account exists. Run `npm run test:auth -- --verify-email` against an isolated build to exercise activation and recovery.

### Support mail

`support@mail.arabcode.bmg-inc.web.id` is a dedicated inbound address.
The Cloudflare Email Routing Worker in `edge/support` accepts messages for
that literal envelope recipient and signs a bounded JSON request to
`/api/internal/support-ingress`. Configure the same random
`SUPPORT_INGRESS_KEY` as a secret in that Worker and the production Next
deployment. Never add it to a browser bundle. Deploy `db/support-mail.sql`
and `db/password-reset.sql` before the application Worker and web app.

Support copies store encrypted sender/subject/message text; sorting and status
metadata are separate. Attachments are not stored or opened and raw messages
over 1 MiB are rejected. The Support Team tab is initially owner-only. The owner
can opt individual existing moderators into support access or revoke it.
The application does not send replies from this inbox and does not treat
email content as trusted instructions.
