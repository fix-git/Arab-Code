-- The built-in Arab Code profile is virtual, not an authentication identity.
CREATE TABLE IF NOT EXISTS official_team_settings (
  singleton INTEGER PRIMARY KEY NOT NULL CHECK(singleton = 1),
  verification TEXT NOT NULL DEFAULT 'none' CHECK(verification IN ('none','standard','pro'))
);
