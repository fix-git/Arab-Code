# Arab Code release checklist

GitHub's **Arab Code verification** workflow validates the exact checkout and runs the app and Worker together against a temporary SQLite fixture. The workflow does not deploy, read provider credentials, call live moderation, or send real email. Keep a required `verify` check on `main` if repository policy allows. A green check is necessary, not permission to deploy.

## 1. Freeze the candidate

- Choose one full Git commit SHA. Build from a fresh exact checkout; use Node `24.24.0` and `npm ci`.
- If an automatic production deployment on `main` could promote the frontend before the Worker is ready, use a non-production candidate and hold the production promotion first. Stop if there is no controlled frontend release path.
- Confirm build and CI are green for that **same** SHA. Confirm public preview data and routing against an isolated environment, not an inherited production binding.

```sh
SHA="$(git rev-parse HEAD)"
ARTIFACT=/tmp/arab-store-"$SHA"
node scripts/worker-release.mjs bundle "$SHA" "$ARTIFACT"
node scripts/worker-release.mjs verify "$SHA" "$ARTIFACT"
```

The lockfile pins the bundler. The artifact contains a self-contained ESM `worker.js` and `manifest.json` with the full SHA, module digest, compatibility settings, and hashes of versioned SQL files. Rebuilding from the same SHA reproduces the upload bytes. Keep the manifest and exact module together. SQL hashes are an inventory, **not** proof any statement was applied or an instruction to run the full schema.

Recovery requirements and isolated drills: [RECOVERY.md](RECOVERY.md).

## 2. Release the compatible Worker first

For OAuth read permissions on existing databases, apply [oauth-read-scopes.sql](db/oauth-read-scopes.sql) once before deploying the Worker. Verify that both `oauth_codes` and `oauth_tokens` have `scope` and `share_picture` columns with defaults of `profile` and `0`. Existing credentials cannot read email. Release the Worker before enabling the new authorization page. Keep the columns on rollback.

1. Record the currently serving Worker version and the previously deployed frontend SHA. Read the fresh response from [List Worker Deployments](https://developers.cloudflare.com/api/workers/deployments/methods/list/) for the exact account and `arab-code-store` script. The version must have 100% traffic; do not use "latest" from a list of uploads. Verify it still matches the known version immediately before changing D1 or promoting the Worker:
   ```sh
   node scripts/worker-release.mjs expect-active before.json "$PREVIOUS_WORKER_VERSION"
   ```
2. Diff reviewed SQL migrations since the previous release. Apply only the required, approved migrations on the intended D1 database after reviewing backup/rollback and compatibility with the old frontend. Verify expected tables, columns and triggers by read-back without exposing user data. Do not apply `db/schema.sql` as a blanket production migration or roll back destructive SQL implicitly.
3. Upload the exact verified `worker.js` as `application/javascript+module` with the manifest's entry point/date/flags; do not rebuild or edit the upload in the provider UI. Ensure the intended D1 resource is bound as `DB` and inherit the existing `VERIFY_KEY` without reading or logging its value. Verify the new release in an isolated Worker/D1 environment; then use the authorized production workflow to promote the explicit candidate version. Stop if unexpected versions, binding type/resource drift, split traffic, schema drift, or failures appear.
4. Fetch **fresh** deployment JSON again and call the modern [Get Worker Version](https://developers.cloudflare.com/api/workers/versions/methods/get/) endpoint for the independently recorded candidate UUID:
   `GET /accounts/{account_id}/workers/workers/arab-code-store/versions/{version_id}?include=modules`.
   This is **not** the legacy `/workers/scripts/{script_name}/versions/{version_id}` endpoint used by some upload tooling. The legacy read returns `resources.script.etag` and binding metadata, not versioned module bytes. An unversioned script download or a matching ETag is not acceptable proof. Save successful provider replies to private temporary files (with restrictive permissions); the checker itself makes no network calls. Don't hand-write observations or upload API files to GitHub, CI, or chat.

   ```sh
   node scripts/worker-release.mjs compare "$SHA" "$ARTIFACT" \
     after.json candidate-version.json "$CANDIDATE_WORKER_VERSION" "$PRODUCTION_D1_ID"
   ```

Do not pass secrets to the checker. It fails closed if provider data cannot prove version, module bytes, date/flags, traffic, and required binding metadata. If module content isn't available or Cloudflare normalizes the payload unexpectedly, stop and investigate instead of bypassing the check. API files are a point-in-time read-back: this check cannot prove freshness, approve a change, or validate D1 migrations. Keep that evidence separately and re-read before frontend promotion.

## 3. Promote the frontend

- Promote only the ready Vercel deployment whose Git commit is exactly `$SHA`, after the Worker comparison and D1 checks pass. Confirm the expected production alias points to this deployment.
- Smoke-check the usual entry points without mutations: landing page, public work, auth/guest routing and protected staff page. A staging account can test signed flows without affecting members. Track the actual production frontend and Worker IDs with the release record.
- If a safety or compatibility check fails, hold the release. Use the recorded prior deployment and its compatible Worker for rollback; assess any data migration separately instead of automatically rewinding it.

## Account email registry release

Apply only `db/account-email-unique.sql` once before the paired Worker and app update. Verify the added column and both partial indexes. The preceding app remains able to sign into existing accounts on the new Worker, but it cannot create human accounts, so keep the paired frontend cutover short. New human registration is fail-closed while the app indexes encrypted legacy OAuth profiles; signed batches compare the exact encrypted snapshot and return no private values to visitors. Check only aggregate pending counts. Existing duplicates are not merged or removed. Rollback retains the additive schema; rolling back to the old Worker restores its old signup behavior.
