-- Additive photo community. Existing videos and catalogue are untouched.
CREATE TABLE IF NOT EXISTS hatri_explore_posts (
 id TEXT PRIMARY KEY CHECK(length(id)=36),
 uid TEXT NOT NULL CHECK(length(uid) BETWEEN 1 AND 128),
 recipe_name TEXT NOT NULL CHECK(length(recipe_name) BETWEEN 1 AND 140),
 username TEXT NOT NULL CHECK(length(username) BETWEEN 1 AND 40),
 width INTEGER NOT NULL CHECK(width BETWEEN 1 AND 1600),
 height INTEGER NOT NULL CHECK(height BETWEEN 1 AND 1600),
 size_bytes INTEGER NOT NULL CHECK(size_bytes BETWEEN 1 AND 524288),
 created_at INTEGER NOT NULL, published_at INTEGER, etag TEXT,
 like_count INTEGER NOT NULL DEFAULT 0 CHECK(like_count>=0),
 CHECK((published_at IS NULL AND etag IS NULL) OR (published_at IS NOT NULL AND etag IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS hatri_explore_feed ON hatri_explore_posts(published_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS hatri_explore_owner ON hatri_explore_posts(uid,published_at DESC,id DESC);
CREATE TABLE IF NOT EXISTS hatri_explore_likes (
 id TEXT NOT NULL REFERENCES hatri_explore_posts(id) ON DELETE CASCADE,
 uid TEXT NOT NULL CHECK(length(uid) BETWEEN 1 AND 128),
 PRIMARY KEY(id,uid)
);
CREATE INDEX IF NOT EXISTS hatri_explore_likes_owner ON hatri_explore_likes(uid);
CREATE TABLE IF NOT EXISTS hatri_explore_reports (
 id TEXT NOT NULL REFERENCES hatri_explore_posts(id) ON DELETE CASCADE,
 uid TEXT NOT NULL CHECK(length(uid) BETWEEN 1 AND 128),
 reason TEXT NOT NULL CHECK(reason IN ('spam','harmful','privacy','copyright','other')),
 PRIMARY KEY(id,uid)
);
CREATE INDEX IF NOT EXISTS hatri_explore_reports_owner ON hatri_explore_reports(uid);
CREATE TABLE IF NOT EXISTS hatri_explore_garbage (
 id TEXT PRIMARY KEY CHECK(length(id)=36), not_before INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS hatri_explore_garbage_due ON hatri_explore_garbage(not_before);
CREATE TRIGGER IF NOT EXISTS hatri_explore_reserve BEFORE INSERT ON hatri_explore_posts
WHEN EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid=NEW.uid)
 OR EXISTS(SELECT 1 FROM hatri_explore_garbage WHERE id=NEW.id)
 OR (SELECT count(*) FROM hatri_explore_posts)+(SELECT count(*) FROM hatri_explore_garbage)>=1000
BEGIN SELECT RAISE(ABORT,'explore_reservation_denied'); END;
CREATE TRIGGER IF NOT EXISTS hatri_explore_update_guard BEFORE UPDATE ON hatri_explore_posts
WHEN NEW.id<>OLD.id OR NEW.uid<>OLD.uid OR NEW.width<>OLD.width OR NEW.height<>OLD.height
 OR NEW.size_bytes<>OLD.size_bytes OR NEW.created_at<>OLD.created_at
 OR (OLD.etag IS NOT NULL AND (NEW.etag IS NOT OLD.etag OR NEW.published_at IS NOT OLD.published_at))
BEGIN SELECT RAISE(ABORT,'explore_update_denied'); END;
CREATE TRIGGER IF NOT EXISTS hatri_explore_enqueue AFTER DELETE ON hatri_explore_posts
BEGIN
 INSERT INTO hatri_explore_garbage VALUES(OLD.id,MAX(OLD.created_at+7200000,CAST(strftime('%s','now') AS INTEGER)*1000+3600000))
 ON CONFLICT(id) DO NOTHING;
END;
CREATE TRIGGER IF NOT EXISTS hatri_explore_like_guard BEFORE INSERT ON hatri_explore_likes
WHEN EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid=NEW.uid)
 OR NOT EXISTS(SELECT 1 FROM hatri_explore_posts WHERE id=NEW.id AND published_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'explore_like_denied'); END;
CREATE TRIGGER IF NOT EXISTS hatri_explore_like_add AFTER INSERT ON hatri_explore_likes
BEGIN UPDATE hatri_explore_posts SET like_count=like_count+1 WHERE id=NEW.id; END;
CREATE TRIGGER IF NOT EXISTS hatri_explore_like_remove AFTER DELETE ON hatri_explore_likes
BEGIN UPDATE hatri_explore_posts SET like_count=like_count-1 WHERE id=OLD.id; END;
CREATE TRIGGER IF NOT EXISTS hatri_explore_report_guard BEFORE INSERT ON hatri_explore_reports
WHEN EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid=NEW.uid)
 OR NOT EXISTS(SELECT 1 FROM hatri_explore_posts WHERE id=NEW.id AND published_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT,'explore_report_denied'); END;
CREATE TRIGGER IF NOT EXISTS hatri_explore_erasure AFTER INSERT ON hatri_kitchen_erasure
BEGIN
 DELETE FROM hatri_explore_posts WHERE uid=NEW.uid;
 DELETE FROM hatri_explore_likes WHERE uid=NEW.uid;
 DELETE FROM hatri_explore_reports WHERE uid=NEW.uid;
END;
