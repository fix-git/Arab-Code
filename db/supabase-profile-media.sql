-- One row per in-flight profile slot. Never store photo bytes here.
CREATE TABLE IF NOT EXISTS profile_media_ops (
  uid TEXT NOT NULL REFERENCES creators(uid) ON DELETE CASCADE,
  slot TEXT NOT NULL CHECK(slot IN ('avatar','cover')),
  token TEXT NOT NULL,
  expires INTEGER NOT NULL,
  previous TEXT NOT NULL,
  previous_box TEXT NOT NULL,
  next TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('uploading','removing','committed')),
  PRIMARY KEY(uid,slot)
);
-- Record the replacement and release the journal in one D1 statement.
CREATE TRIGGER IF NOT EXISTS profile_media_commit
AFTER UPDATE OF state ON profile_media_ops WHEN NEW.state='committed'
BEGIN
  DELETE FROM profile_images WHERE uid=NEW.uid AND slot=NEW.slot AND NEW.next='';
  INSERT INTO profile_images(uid,slot,url,delete_box)
  SELECT NEW.uid,NEW.slot,NEW.next,'' WHERE NEW.next<>''
  ON CONFLICT(uid,slot) DO UPDATE SET url=excluded.url,delete_box='';
  -- Legacy cleanup triggers may enqueue the old image even though the
  -- foreground operation has already confirmed removal at its host.
  DELETE FROM profile_removals WHERE box=NEW.previous_box AND NEW.previous_box<>'';
  DELETE FROM profile_media_ops WHERE uid=NEW.uid AND slot=NEW.slot;
END;

-- Preserve ImgBB cleanup; never enqueue empty delete tokens for Storage refs.
DROP TRIGGER IF EXISTS profile_after_delete;
DROP TRIGGER IF EXISTS profile_after_update;
CREATE TRIGGER profile_after_delete
AFTER DELETE ON profile_images WHEN OLD.delete_box<>''
BEGIN
  INSERT OR IGNORE INTO profile_removals(box) VALUES(OLD.delete_box);
END;
CREATE TRIGGER profile_after_update
AFTER UPDATE ON profile_images WHEN OLD.url<>NEW.url AND OLD.delete_box<>''
BEGIN
  INSERT OR IGNORE INTO profile_removals(box) VALUES(OLD.delete_box);
END;
