-- Store a private Supabase object ID, not the image or an external URL.
CREATE TABLE IF NOT EXISTS oauth_app_logos (
 client_id TEXT PRIMARY KEY REFERENCES oauth_clients(id) ON DELETE CASCADE,
 image_id TEXT UNIQUE CHECK(image_id IS NULL OR (length(image_id)=32 AND image_id NOT GLOB '*[^A-Za-z0-9_-]*'))
);
CREATE TRIGGER IF NOT EXISTS oauth_logo_replaced AFTER UPDATE OF image_id ON oauth_app_logos
 WHEN OLD.image_id IS NOT NULL AND OLD.image_id IS NOT NEW.image_id
 BEGIN
  INSERT OR IGNORE INTO profile_removals(box,due) VALUES('supabase:'||OLD.image_id,0);
 END;
CREATE TRIGGER IF NOT EXISTS oauth_logo_deleted AFTER DELETE ON oauth_app_logos
 WHEN OLD.image_id IS NOT NULL
 BEGIN
  INSERT OR IGNORE INTO profile_removals(box,due) VALUES('supabase:'||OLD.image_id,0);
 END;
