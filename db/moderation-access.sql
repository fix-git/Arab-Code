-- No seed owner and no legacy staff migration: ownership is verified-email bound.
CREATE TABLE IF NOT EXISTS moderation_access (
  uid TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member' CHECK(role IN ('member','moderator')),
  verification TEXT NOT NULL DEFAULT 'none' CHECK(verification IN ('none','standard','pro'))
);
-- Latest fresh Google OAuth owner attestation; access also requires its live session.
CREATE TABLE IF NOT EXISTS moderation_google_proof (
  uid TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  owner_key TEXT NOT NULL
);
