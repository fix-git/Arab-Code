-- One-time additive migration for existing D1 databases.
-- Does not rebuild users, drop rows, or alter foreign-key relationships.
ALTER TABLE users ADD COLUMN provider_hint TEXT
  CHECK(provider_hint IN ('discord','vanitasx','vercel'));
