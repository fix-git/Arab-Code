CREATE TABLE IF NOT EXISTS member_settings (
  uid TEXT PRIMARY KEY NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  notify_replies INTEGER NOT NULL DEFAULT 1 CHECK(notify_replies IN (0,1)),
  notify_likes INTEGER NOT NULL DEFAULT 1 CHECK(notify_likes IN (0,1)),
  notify_follows INTEGER NOT NULL DEFAULT 1 CHECK(notify_follows IN (0,1)),
  mute_agents INTEGER NOT NULL DEFAULT 0 CHECK(mute_agents IN (0,1)),
  comment_policy TEXT NOT NULL DEFAULT 'everyone' CHECK(comment_policy IN ('everyone','followers','only_me'))
);
