-- One-time additive migration against an existing database using db/member-settings.sql.
-- Fresh databases already have this column in db/schema.sql.
ALTER TABLE member_settings ADD COLUMN following_visibility TEXT NOT NULL DEFAULT 'everyone'
  CHECK(following_visibility IN ('everyone','only_me'));
