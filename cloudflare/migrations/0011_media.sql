-- Fresh-launch community video metadata and private R2 lifecycle.
CREATE TABLE IF NOT EXISTS hatri_media (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=36),
 uid TEXT NOT NULL CHECK(length(uid) BETWEEN 1 AND 128),
 status TEXT NOT NULL CHECK(status IN ('uploading','published')),
 title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 80),
 recipe_name TEXT NOT NULL CHECK(length(recipe_name) BETWEEN 1 AND 140),
 caption TEXT NOT NULL CHECK(length(caption)<=240),
 credit TEXT NOT NULL CHECK(length(credit)<=40),
 subtitles TEXT NOT NULL CHECK(length(CAST(subtitles AS BLOB))<=24576),
 subtitle_language TEXT NOT NULL CHECK(subtitle_language IN ('en','hi')),
 content_type TEXT NOT NULL CHECK(content_type IN ('video/mp4','video/webm','video/quicktime')),
 size_bytes INTEGER NOT NULL CHECK(size_bytes BETWEEN 1 AND 104857600),
 created_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 published_at INTEGER,
 etag TEXT,
 CHECK((status='uploading' AND published_at IS NULL AND etag IS NULL) OR
       (status='published' AND published_at IS NOT NULL AND etag IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS hatri_media_feed ON hatri_media(status,published_at,id);
CREATE INDEX IF NOT EXISTS hatri_media_owner ON hatri_media(uid,status,published_at);
CREATE INDEX IF NOT EXISTS hatri_media_expiry ON hatri_media(status,expires_at);
CREATE TABLE IF NOT EXISTS hatri_media_reports (
 id TEXT NOT NULL REFERENCES hatri_media(id) ON DELETE CASCADE,
 uid TEXT NOT NULL CHECK(length(uid) BETWEEN 1 AND 128),
 reason TEXT NOT NULL CHECK(reason IN ('spam','harmful','privacy','copyright','other')),
 created_at INTEGER NOT NULL,
 PRIMARY KEY(id,uid)
);
CREATE INDEX IF NOT EXISTS hatri_media_report_owner ON hatri_media_reports(uid);
-- Garbage remains charged against the app's storage cap until R2 confirms deletion.
-- The grace period allows already-admitted uploads to finish.
CREATE TABLE IF NOT EXISTS hatri_media_garbage (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=36),
 size_bytes INTEGER NOT NULL CHECK(size_bytes BETWEEN 1 AND 104857600),
 not_before INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS hatri_media_garbage_due ON hatri_media_garbage(not_before);
CREATE TABLE IF NOT EXISTS hatri_media_budget (
 scope TEXT PRIMARY KEY,
 day INTEGER NOT NULL,
 used INTEGER NOT NULL CHECK(used BETWEEN 1 AND 100),
 last_at INTEGER NOT NULL
);
CREATE TRIGGER IF NOT EXISTS hatri_media_reserve
BEFORE INSERT ON hatri_media
WHEN EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid=NEW.uid)
 OR EXISTS(SELECT 1 FROM hatri_media_garbage WHERE id=NEW.id)
 OR (SELECT count(*) FROM hatri_media)+(SELECT count(*) FROM hatri_media_garbage)>=1000
 OR coalesce((SELECT sum(size_bytes) FROM hatri_media),0)+coalesce((SELECT sum(size_bytes) FROM hatri_media_garbage),0)+NEW.size_bytes>2147483648
BEGIN SELECT RAISE(ABORT,'media_reservation_denied'); END;
CREATE TRIGGER IF NOT EXISTS hatri_media_update_guard
BEFORE UPDATE ON hatri_media
WHEN NEW.id<>OLD.id OR NEW.uid<>OLD.uid OR NEW.size_bytes<>OLD.size_bytes
 OR NEW.content_type<>OLD.content_type OR NEW.created_at<>OLD.created_at
 OR NEW.expires_at<>OLD.expires_at
 OR (OLD.status='published' AND (NEW.status<>OLD.status OR NEW.etag IS NOT OLD.etag OR NEW.published_at IS NOT OLD.published_at))
 OR EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid=NEW.uid)
BEGIN SELECT RAISE(ABORT,'media_update_denied'); END;
CREATE TRIGGER IF NOT EXISTS hatri_media_enqueue_delete
AFTER DELETE ON hatri_media
BEGIN
 INSERT INTO hatri_media_garbage(id,size_bytes,not_before)
 VALUES(OLD.id,OLD.size_bytes,MAX(OLD.expires_at,CAST(strftime('%s','now') AS INTEGER)*1000)+3600000)
 ON CONFLICT(id) DO NOTHING;
END;
CREATE TRIGGER IF NOT EXISTS hatri_media_report_guard
BEFORE INSERT ON hatri_media_reports
WHEN EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid=NEW.uid)
 OR NOT EXISTS(SELECT 1 FROM hatri_media WHERE id=NEW.id AND status='published')
BEGIN SELECT RAISE(ABORT,'media_report_denied'); END;
CREATE TRIGGER IF NOT EXISTS hatri_media_budget_insert_guard
BEFORE INSERT ON hatri_media_budget
WHEN substr(NEW.scope,1,5)='user:' AND EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid=substr(NEW.scope,6))
BEGIN SELECT RAISE(ABORT,'media_reservation_denied'); END;
CREATE TRIGGER IF NOT EXISTS hatri_media_budget_update_guard
BEFORE UPDATE ON hatri_media_budget
WHEN substr(NEW.scope,1,5)='user:' AND EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid=substr(NEW.scope,6))
BEGIN SELECT RAISE(ABORT,'media_reservation_denied'); END;
CREATE TRIGGER IF NOT EXISTS hatri_media_account_erasure
AFTER INSERT ON hatri_kitchen_erasure
BEGIN
 DELETE FROM hatri_media WHERE uid=NEW.uid;
 DELETE FROM hatri_media_reports WHERE uid=NEW.uid;
 DELETE FROM hatri_media_budget WHERE scope='user:'||NEW.uid;
END;
