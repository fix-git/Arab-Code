-- Security hardening migration for Cloudflare D1 (arab-code-users).
-- Apply before deploying the matching worker code (db/worker.ts).
-- Rollback: DROP INDEX IF EXISTS admin_audit_created;
--
-- Verified against db/schema.sql: creators.handle is UNIQUE (auto-indexed),
-- comment_links.child is the PK, follows has PK(uid,target) + by_creator —
-- so no redundant indexes are added here. The one genuine gap:
-- admin_audit is listed chronologically but only indexed by (target,id).

-- Supports the chronological admin audit feed (ORDER BY created DESC,id DESC).
CREATE INDEX IF NOT EXISTS admin_audit_created ON admin_audit(created DESC,id DESC);

-- NOTE on substring searches (instr(handle/name, term) in followList and
-- directory): a B-tree cannot accelerate `contains` lookups, and profile
-- display names in D1 are searchable plaintext only where stored as such.
-- These endpoints are now rate-limited in the app layer and LIMIT-bounded;
-- a full FTS5 migration is left as a measured follow-up (see report),
-- because search terms are matched against display names that also live in
-- sealed profile boxes and cannot be indexed without a plaintext shadow.
