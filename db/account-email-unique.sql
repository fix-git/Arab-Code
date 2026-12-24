-- Additive rollout. Existing accounts are not merged or deleted.
ALTER TABLE users ADD COLUMN account_email_key TEXT;
CREATE INDEX IF NOT EXISTS users_oauth_email_key ON users(account_email_key) WHERE provider IN ('google','github','vanitasx','discord','vercel');
CREATE INDEX IF NOT EXISTS users_pending_oauth_email_key ON users(id) WHERE provider IN ('google','github','vanitasx','discord','vercel') AND account_email_key IS NULL;
