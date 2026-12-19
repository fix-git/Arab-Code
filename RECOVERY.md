# Recovery runbook

Never run a restore against production to test readiness. A D1 point-in-time restore rewinds the selected database, not the app or its separate media. Preserve the affected live system and decide the acceptable data-loss window before making a live restore decision.

## Establish the recovery points

- Check D1 [Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/) and record the database identity, recoverable timestamp and corresponding application/Worker releases in a private release record. During a drill, use an isolated instance with synthetic data; never send a production dump to GitHub, CI logs, or shared files.
- Supabase database backups [exclude Storage objects](https://supabase.com/docs/guides/platform/backups). Profile/cover images and app logos are private bucket objects; keep a separate encrypted, access-controlled copy of those objects and a checksum manifest. Set a deletion/expiry policy before backing up real files; do not retain removed member media indefinitely.
- Reconcile the recovery point and object manifest before promotion: the expected objects are the managed IDs referenced by `profile_images` and `oauth_app_logos`, not every object present in the bucket. A D1 recovery point alone does not prove that the matching objects can be recovered. Treat unresolved legacy media and in-flight changes as separate checks.
- Keep the environment secrets required to read the restored database in the approved secret manager, separate from the database backup. Never commit them.

## Test recovery

Run `node scripts/recovery-drill.mts` in a clean Node 24 checkout with dependencies installed. It restores synthetic D1-compatible SQLite data and a separate media fixture into temporary state, checks SQLite integrity and foreign keys, reconciles media IDs, verifies bytes, and checks OAuth badge metadata. It does not contact a provider. Real recovery readiness additionally requires a managed isolated restore from a verified point and a complete, approved private media backup. Keep the isolated environment disconnected from live notifications, agents and production OAuth callbacks.

Before a real release involving restoration, verify read-only critical flows in the restored environment first. Then require owner approval for any live replacement or rollback that would discard production writes. Consult [the release runbook](RELEASE.md) for pairing the matching frontend and Worker.
