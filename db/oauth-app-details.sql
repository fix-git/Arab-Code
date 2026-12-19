-- Apply these additions once before releasing the OAuth management pages.
ALTER TABLE oauth_clients ADD COLUMN homepage TEXT NOT NULL DEFAULT '';
ALTER TABLE oauth_clients ADD COLUMN description TEXT NOT NULL DEFAULT '';
ALTER TABLE oauth_clients ADD COLUMN show_details INTEGER NOT NULL DEFAULT 1 CHECK(show_details IN (0,1));
CREATE TRIGGER IF NOT EXISTS oauth_callback_changed AFTER UPDATE OF redirect_uri ON oauth_clients
 WHEN OLD.redirect_uri IS NOT NEW.redirect_uri
 BEGIN
  DELETE FROM oauth_codes WHERE client_id=NEW.id;
 END;
