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
 INSERT INTO hatri_primary_enrollment(uid,epoch,mode) VALUES(NEW.uid,NEW.new_epoch,'read')
 ON CONFLICT(uid) DO UPDATE SET epoch=excluded.epoch,mode='read';
END;
