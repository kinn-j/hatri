-- Additive only. Applying this migration does not enroll anyone, move data,
-- change the current pilot, or open/close any write fence.
CREATE TABLE IF NOT EXISTS hatri_primary_enrollment (
 uid TEXT PRIMARY KEY NOT NULL CHECK(length(uid) BETWEEN 1 AND 128),
 epoch TEXT UNIQUE NOT NULL CHECK(length(epoch) BETWEEN 16 AND 80),
 mode TEXT NOT NULL CHECK(mode IN ('read','write'))
);
-- Keep the final closed snapshot per epoch, not every historical revision.
CREATE TABLE IF NOT EXISTS hatri_primary_archive (
 uid TEXT NOT NULL,
 epoch TEXT NOT NULL,
 revision INTEGER NOT NULL,
 payload TEXT NOT NULL CHECK(json_valid(payload)),
 updated_at INTEGER NOT NULL,
 PRIMARY KEY(uid,epoch)
);
-- Explicit operator receipt. Only use after verified recovery parity and after
-- all devices have reconciled their journals. SQL cannot verify Firestore.
CREATE TABLE IF NOT EXISTS hatri_primary_rearm (
 uid TEXT NOT NULL,
 old_epoch TEXT NOT NULL,
 old_revision INTEGER NOT NULL CHECK(old_revision BETWEEN 1 AND 9007199254740991),
 new_epoch TEXT UNIQUE NOT NULL CHECK(length(new_epoch) BETWEEN 16 AND 80),
 PRIMARY KEY(uid,old_epoch),
 CHECK(old_epoch<>new_epoch)
);
CREATE TRIGGER IF NOT EXISTS hatri_primary_rearm_guard
BEFORE INSERT ON hatri_primary_rearm
WHEN NOT EXISTS (
 SELECT 1 FROM hatri_primary_preferences p
 JOIN hatri_primary_write_fence f ON f.epoch=p.epoch
 WHERE p.uid=NEW.uid AND p.epoch=NEW.old_epoch
 AND p.revision=NEW.old_revision AND f.state='closed'
) OR EXISTS (SELECT 1 FROM hatri_primary_write_fence WHERE epoch=NEW.new_epoch)
 OR EXISTS (SELECT 1 FROM hatri_primary_enrollment WHERE epoch=NEW.new_epoch)
 OR EXISTS (SELECT 1 FROM hatri_primary_enrollment
            WHERE uid=NEW.uid AND (epoch<>NEW.old_epoch OR mode<>'read'))
BEGIN SELECT RAISE(ABORT,'primary_rearm_not_ready'); END;
-- Archive and remove only the exact terminal active row in one atomic statement.
-- An archive conflict aborts the entire operation. No fence or marker is changed.
CREATE TRIGGER IF NOT EXISTS hatri_primary_rearm_archive
AFTER INSERT ON hatri_primary_rearm
BEGIN
 INSERT INTO hatri_primary_archive(uid,epoch,revision,payload,updated_at)
 SELECT uid,epoch,revision,payload,updated_at FROM hatri_primary_preferences
 WHERE uid=NEW.uid AND epoch=NEW.old_epoch AND revision=NEW.old_revision;
 DELETE FROM hatri_primary_preferences
 WHERE uid=NEW.uid AND epoch=NEW.old_epoch AND revision=NEW.old_revision;
 UPDATE hatri_primary_enrollment SET epoch=NEW.new_epoch,mode='read'
 WHERE uid=NEW.uid AND epoch=NEW.old_epoch;
 INSERT INTO hatri_primary_enrollment(uid,epoch,mode)
 SELECT NEW.uid,NEW.new_epoch,'read'
 WHERE NOT EXISTS (SELECT 1 FROM hatri_primary_enrollment WHERE uid=NEW.uid);
END;

-- Enrollment is an administrative record, not a client API. Reserve fresh
-- epochs before opening their fence; never redirect an existing active row.
CREATE TRIGGER IF NOT EXISTS hatri_primary_enrollment_insert_guard
BEFORE INSERT ON hatri_primary_enrollment
WHEN EXISTS (SELECT 1 FROM hatri_primary_write_fence WHERE epoch=NEW.epoch)
 OR EXISTS (SELECT 1 FROM hatri_primary_preferences WHERE uid=NEW.uid)
 OR EXISTS (SELECT 1 FROM hatri_primary_enrollment WHERE uid=NEW.uid OR epoch=NEW.epoch)
BEGIN SELECT RAISE(ABORT,'primary_enrollment_not_ready'); END;
CREATE TRIGGER IF NOT EXISTS hatri_primary_enrollment_update_guard
BEFORE UPDATE ON hatri_primary_enrollment
WHEN NEW.uid<>OLD.uid OR (
 NEW.epoch<>OLD.epoch AND (
  EXISTS (SELECT 1 FROM hatri_primary_preferences WHERE uid=OLD.uid)
  OR NOT EXISTS (SELECT 1 FROM hatri_primary_write_fence WHERE epoch=OLD.epoch AND state='closed')
  OR NOT EXISTS (SELECT 1 FROM hatri_primary_archive WHERE uid=OLD.uid AND epoch=OLD.epoch)
  OR NOT EXISTS (SELECT 1 FROM hatri_primary_rearm WHERE uid=OLD.uid AND old_epoch=OLD.epoch AND new_epoch=NEW.epoch)
  OR EXISTS (SELECT 1 FROM hatri_primary_write_fence WHERE epoch=NEW.epoch)
  OR NEW.mode<>'read'
 )
)
BEGIN SELECT RAISE(ABORT,'primary_enrollment_not_ready'); END;
CREATE TRIGGER IF NOT EXISTS hatri_primary_enrollment_no_delete
BEFORE DELETE ON hatri_primary_enrollment
BEGIN SELECT RAISE(ABORT,'primary_enrollment_terminal'); END;
