-- Existing credentials keep their original profile permissions. Apply once before the Worker.
ALTER TABLE oauth_codes ADD COLUMN scope TEXT NOT NULL DEFAULT 'profile' CHECK(scope IN ('profile','profile user:email','read:user','read:user user:email','user:email'));
ALTER TABLE oauth_codes ADD COLUMN share_picture INTEGER NOT NULL DEFAULT 0 CHECK(share_picture IN (0,1));
ALTER TABLE oauth_tokens ADD COLUMN scope TEXT NOT NULL DEFAULT 'profile' CHECK(scope IN ('profile','profile user:email','read:user','read:user user:email','user:email'));
ALTER TABLE oauth_tokens ADD COLUMN share_picture INTEGER NOT NULL DEFAULT 0 CHECK(share_picture IN (0,1));
