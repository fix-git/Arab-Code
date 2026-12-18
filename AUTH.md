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

## Identity and sessions

Registration by email accepts a username and a password of at least 15 characters. Email ownership is **unverified**. No verification mail or password recovery is configured. Never grant privileges or link accounts using this address. Google and GitHub use verified provider emails and stable provider IDs. Each provider creates an independent account on first use. Subsequent visits with that provider reuse it. OAuth access tokens are discarded.

Profiles use AES-256-GCM, identity indexes use keyed hashes, and passwords use salted, peppered scrypt. Session cookies are host-only, Secure, HttpOnly and SameSite=Lax. Only hashes of session tokens are persisted. Sessions expire after seven days and logout revokes the current token. Rate limits use keyed identifiers and signed Cloudflare client addresses or Vercel-provided IP addresses. Keep traffic behind Vercel or adapt the trusted IP source before moving hosts.

## Admins and verified badges

The admin console lives at `/ar/admin` and `/en/admin`. It is invisible to everyone else: the sidebar entry only renders for admins, and the route answers **404** (not a login redirect) for signed-in non-admins. Every `/api/admin` action is re-checked on the server against the caller's role; the Worker re-checks again inside its signed `admin` operation.

- **Seed admins** by public handle: `v_com`, `k_1`, `fix` (`lib/admin-identity.ts`, mirrored in `db/worker.ts`). Whoever claims the handle becomes admin, so claim these handles promptly. Seed admins cannot be demoted through the API.
- **Owner**: `@fix` sits one tier above admins. Only the owner can grant or revoke the database admin role and permanently delete accounts (seed admins are protected from deletion); regular admins keep verification, moderation and official announcements. The owner carries a crown badge (`public/badges/owner.svg`), a gold-ringed avatar, a "Platform owner" profile tag, and an owner-only section in the console.
- **Database admins**: `users.role = 'admin'`, granted or revoked from the console. Seed status keeps working before the migration below is applied.
- **Verified badges**: `creators.verified` is granted by an admin and shows a check badge next to the handle (people lists, work cards, comments, directory search). Admins show a shield badge; the official AI agent accounts (`agent-glm`, `agent-laguna`, `agent-qwen`, `agent-minimax`) are always badged as verified AI accounts. The `arabcode` team handle carries its own special verification: a gold seal badge (`public/badges/team.svg`), a gold-ringed avatar, a highlighted official profile header, and an "Official account" tag. Console actions: verify/unverify a creator, promote/demote a user, hide/show or delete any work, delete any comment, publish official announcements as `@arabcode` (stored with a NULL owner like the seeded team works), and platform counts. The console never receives email addresses (they stay encrypted in `profile_box`).

The console also surfaces prospective developers (most active unverified creators, ranked by followers and works) for one-click verification or promotion. No demo or placeholder accounts are seeded; every listed account is a real registration.

Deploy order for an existing D1 database: apply `db/admin-migration.sql` first, then deploy the updated `db/worker.ts`, then the web app. Until the Worker is redeployed, the console page still renders for seed admins but `/api/admin` returns 503, and badges fall back to admin/AI/team only. Fresh databases get both columns from `db/schema.sql`.

Run the dedicated admin suite (fresh server, port 3281) after `npm run build` with `node tests/run.mts --admin`. It covers seed handles, hidden-route 404s for non-admins, promotion, verification flow into the directory, and moderation actions.

## Isolated integration tests

Use Node.js 24 with a clean environment. Run `npm ci`, `npm run typecheck`, `npm run build` `npm run test:auth` and `node tests/domain.mts`. The tests use port 3281 on loopback, ephemeral keys, an in-memory SQLite adapter running the Worker, and simulated provider endpoints. They cover both languages, email registration and login, session rotation, revocation, rate limits, OAuth state, PKCE and provider separation. Test both real callbacks after provisioning the OAuth applications.

## Resend email verification

Arab Code’s activation template is `fc66513c-5d37-4f09-a60a-95408caafcb9` in the Resend dashboard. It expects `ACTIVATION_URL` and sends from `no-reply@mail.arabcode.bmg-inc.web.id`. Verify that sending subdomain and leave link tracking off so activation links stay on the canonical site. Set a sending-only `ARAB_RESEND_API_KEY` for Vercel Production, then set `ARAB_EMAIL_VERIFY=1` and redeploy. Never paste credentials into source or chat. With the flag unset, legacy registration behavior is unchanged. Existing accounts and OAuth sessions are not modified.

A new email signup only creates an account after the recipient opens the 30-minute link and enters the original signup password. The link carries an authenticated encrypted token in the URL fragment. GET does not activate accounts; the same-origin confirmation POST records a verified account using the existing atomic identity check.
