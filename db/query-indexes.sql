-- Additive indexes for existing databases (also present in schema.sql for
-- fresh installs). IF NOT EXISTS makes this safe to re-run. No data changes.
-- Admin analytics filter users by created_at range.
CREATE INDEX IF NOT EXISTS users_created_at ON users(created_at);
-- deviceSessions / revokeDevice filter by user_id AND expiry together.
CREATE INDEX IF NOT EXISTS sessions_user_expiry ON sessions(user_id,expires_at);
-- Moderation counts and queues filter review/report rows by state.
CREATE INDEX IF NOT EXISTS work_reviews_state ON work_reviews(state);
CREATE INDEX IF NOT EXISTS comment_reviews_state_created ON comment_reviews(state,created);
CREATE INDEX IF NOT EXISTS safety_reports_state_created ON safety_reports(state,created DESC);
