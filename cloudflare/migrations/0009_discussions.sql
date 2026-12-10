-- Fresh-launch discussion storage, no legacy Firestore import.
CREATE TABLE IF NOT EXISTS hatri_discussion_messages (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=36),
 recipe TEXT NOT NULL CHECK(length(recipe) BETWEEN 1 AND 200),
 parent_id TEXT,
 uid TEXT NOT NULL CHECK(length(uid) BETWEEN 1 AND 128),
 body TEXT NOT NULL CHECK(length(body) BETWEEN 1 AND 1000),
 created_at INTEGER NOT NULL CHECK(created_at>=0),
 edited_at INTEGER CHECK(edited_at>=created_at),
 UNIQUE(recipe,id),
 FOREIGN KEY(recipe,parent_id) REFERENCES hatri_discussion_messages(recipe,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS hatri_discussion_page ON hatri_discussion_messages(recipe,parent_id,created_at,id);
CREATE INDEX IF NOT EXISTS hatri_discussion_owner ON hatri_discussion_messages(uid);
CREATE TABLE IF NOT EXISTS hatri_discussion_likes (
 message_id TEXT NOT NULL REFERENCES hatri_discussion_messages(id) ON DELETE CASCADE,
 uid TEXT NOT NULL CHECK(length(uid) BETWEEN 1 AND 128),
 PRIMARY KEY(message_id,uid)
);
CREATE INDEX IF NOT EXISTS hatri_discussion_likes_owner ON hatri_discussion_likes(uid);
CREATE TABLE IF NOT EXISTS hatri_discussion_reports (
 message_id TEXT NOT NULL REFERENCES hatri_discussion_messages(id) ON DELETE CASCADE,
 uid TEXT NOT NULL CHECK(length(uid) BETWEEN 1 AND 128),
 reason TEXT NOT NULL CHECK(reason IN ('spam','harassment','inappropriate','other')),
 created_at INTEGER NOT NULL CHECK(created_at>=0),
 PRIMARY KEY(message_id,uid)
);
CREATE INDEX IF NOT EXISTS hatri_discussion_reports_owner ON hatri_discussion_reports(uid);
CREATE TABLE IF NOT EXISTS hatri_discussion_budget (
 scope TEXT PRIMARY KEY NOT NULL,
 day INTEGER NOT NULL CHECK(day>=0),
 used INTEGER NOT NULL CHECK(used BETWEEN 1 AND 2000)
);
-- Replies are one level deep and cannot attach to another recipe.
CREATE TRIGGER IF NOT EXISTS hatri_discussion_parent_guard
BEFORE INSERT ON hatri_discussion_messages
WHEN NEW.parent_id IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM hatri_discussion_messages
 WHERE id=NEW.parent_id AND recipe=NEW.recipe AND parent_id IS NULL
)
BEGIN SELECT RAISE(ABORT,'discussion_parent_invalid'); END;
-- Keep ownership and parent immutable and fence concurrent erased users.
CREATE TRIGGER IF NOT EXISTS hatri_discussion_message_update_guard
BEFORE UPDATE ON hatri_discussion_messages
WHEN NEW.uid<>OLD.uid OR NEW.id<>OLD.id OR NEW.recipe<>OLD.recipe
 OR NEW.parent_id IS NOT OLD.parent_id OR NEW.created_at<>OLD.created_at
 OR EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid=NEW.uid)
BEGIN SELECT RAISE(ABORT,'discussion_update_invalid'); END;
CREATE TRIGGER IF NOT EXISTS hatri_discussion_message_erased
BEFORE INSERT ON hatri_discussion_messages
WHEN EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid=NEW.uid)
BEGIN SELECT RAISE(ABORT,'kitchen_erased'); END;
CREATE TRIGGER IF NOT EXISTS hatri_discussion_like_erased
BEFORE INSERT ON hatri_discussion_likes
WHEN EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid=NEW.uid)
BEGIN SELECT RAISE(ABORT,'kitchen_erased'); END;
CREATE TRIGGER IF NOT EXISTS hatri_discussion_report_erased
BEFORE INSERT ON hatri_discussion_reports
WHEN EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid=NEW.uid)
BEGIN SELECT RAISE(ABORT,'kitchen_erased'); END;
-- Erasing a kitchen also erases discussion data in the same transaction.
CREATE TRIGGER IF NOT EXISTS hatri_discussion_account_erasure
AFTER INSERT ON hatri_kitchen_erasure
BEGIN
 DELETE FROM hatri_discussion_messages WHERE uid=NEW.uid;
 DELETE FROM hatri_discussion_likes WHERE uid=NEW.uid;
 DELETE FROM hatri_discussion_reports WHERE uid=NEW.uid;
 DELETE FROM hatri_discussion_budget WHERE scope='user:'||NEW.uid;
END;

-- Budget records cannot recreate an erased user's account-linked metadata.
CREATE TRIGGER IF NOT EXISTS hatri_discussion_budget_erased_insert
BEFORE INSERT ON hatri_discussion_budget
WHEN substr(NEW.scope,1,5)='user:' AND EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid=substr(NEW.scope,6))
BEGIN SELECT RAISE(ABORT,'kitchen_erased'); END;
CREATE TRIGGER IF NOT EXISTS hatri_discussion_budget_erased_update
BEFORE UPDATE ON hatri_discussion_budget
WHEN substr(NEW.scope,1,5)='user:' AND EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid=substr(NEW.scope,6))
BEGIN SELECT RAISE(ABORT,'kitchen_erased'); END;
