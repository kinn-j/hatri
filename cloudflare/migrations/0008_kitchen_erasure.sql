-- Terminal erasure fence for fresh-launch kitchens only.
-- Retain only the UID and timestamp to prevent stale devices recreating data.
CREATE TABLE IF NOT EXISTS hatri_kitchen_erasure (
 uid TEXT PRIMARY KEY NOT NULL CHECK(length(uid) BETWEEN 1 AND 128),
 erased_at INTEGER NOT NULL CHECK(erased_at>=0)
);
CREATE TRIGGER IF NOT EXISTS hatri_kitchen_erase_payload
AFTER INSERT ON hatri_kitchen_erasure
BEGIN
 DELETE FROM hatri_kitchens WHERE uid=NEW.uid;
END;
CREATE TRIGGER IF NOT EXISTS hatri_kitchen_no_recreate
BEFORE INSERT ON hatri_kitchens
WHEN EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid=NEW.uid)
BEGIN
 SELECT RAISE(ABORT,'kitchen_erased');
END;
CREATE TRIGGER IF NOT EXISTS hatri_kitchen_no_restore
BEFORE UPDATE ON hatri_kitchens
WHEN EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid=NEW.uid OR uid=OLD.uid)
BEGIN
 SELECT RAISE(ABORT,'kitchen_erased');
END;
