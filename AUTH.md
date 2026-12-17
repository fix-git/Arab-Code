# Arab code authentication

## Routes and language

The Arabic and English pages live under `/ar` and `/en`. An explicit prefix sets the language. The homepage language switch preserves the path, query and fragment. Visits to `/`, `/login` and `/account` use the last language cookie, defaulting to Arabic. Login inherits the homepage theme.

## Production setup

- Next.js serves pages and authentication from `https://arabcode.bmg.nx.kg`. Keep the canonical hostname in `lib/site.ts` in sync with both OAuth apps.
- The public hostname is a Stackryze CNAME to `arab-code-bmg.pages.dev`. The Cloudflare Pages project `arab-code-bmg` forwards to `arab-code-beta.vercel.app` on Vercel. Compile `edge/gateway.ts` to an ES module named `_worker.js` for Pages direct upload on the production branch. Gateway changes need a separate Pages deployment. Keep the Vercel origin alias attached to the project and avoid configuring a platform redirect on it.
- Store the same random 32-byte hex string as `ARAB_EDGE_KEY` in the production secrets on Pages and Vercel. The gateway signs the client address for rate limiting. Check both settings before enabling canonical redirects. The application rejects unsigned address overrides.
- In Cloudflare, apply `db/schema.sql` to D1 database `arab-code-users`. Deploy `db/worker.ts` as the module worker `arab-code-store` with the D1 binding `DB` and base64 DER SPKI P-256 public key in `VERIFY_KEY`. The Worker accepts signed commands at the address in `lib/auth/store.ts`. It has no general SQL endpoint. Changes to this Worker require a separate Cloudflare deployment.
- Set production-only Vercel secrets `ARAB_DB_SIGNING_KEY` (matching base64 DER PKCS8 P-256 private key) and `ARAB_AUTH_KEY` (32 random bytes encoded as base64). Never expose these values to the client, a preview deployment, or logs. Keep a secure recovery copy when provisioning keys. Losing or blindly replacing the application key breaks existing profiles, password verification and identity lookups. Plan a migration before rotation.
- For Google, register a Web application with redirect URI `https://arabcode.bmg.nx.kg/api/auth/callback/google`. Configure `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in Vercel.
- For GitHub, register an OAuth App with callback URL `https://arabcode.bmg.nx.kg/api/auth/callback/github`. Configure `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`. Redeploy production after changing environment variables. Keep secrets sensitive.

## Identity and sessions

Registration by email accepts a username and a password of at least 15 characters. Email ownership is **unverified**. No verification mail or password recovery is configured. Never grant privileges or link accounts using this address. Google and GitHub use verified provider emails and stable provider IDs. Each provider creates an independent account on first use. Subsequent visits with that provider reuse it. OAuth access tokens are discarded.

Profiles use AES-256-GCM, identity indexes use keyed hashes, and passwords use salted, peppered scrypt. Session cookies are host-only, Secure, HttpOnly and SameSite=Lax. Only hashes of session tokens are persisted. Sessions expire after seven days and logout revokes the current token. Rate limits use keyed identifiers and signed Cloudflare client addresses or Vercel-provided IP addresses. Keep traffic behind Vercel or adapt the trusted IP source before moving hosts.

## Isolated integration tests

Use Node.js 24 with a clean environment. Run `npm ci`, `npm run typecheck`, `npm run build` and `npm run test:auth`. The tests use port 3281 on loopback, ephemeral keys, an in-memory SQLite adapter running the Worker, and simulated provider endpoints. They cover both languages, email registration and login, session rotation, revocation, rate limits, OAuth state, PKCE and provider separation. Test both real callbacks after provisioning the OAuth applications.
