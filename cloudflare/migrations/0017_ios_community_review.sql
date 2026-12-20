-- Additive, default pending. The API only enforces review when explicitly
-- enabled after the owner has reviewed existing public content.
ALTER TABLE hatri_discussion_messages ADD COLUMN review_version INTEGER NOT NULL DEFAULT 1 CHECK(review_version>=1);
ALTER TABLE hatri_discussion_messages ADD COLUMN reviewed INTEGER NOT NULL DEFAULT 0 CHECK(reviewed IN (0,1));
ALTER TABLE hatri_explore_posts ADD COLUMN review_version INTEGER NOT NULL DEFAULT 1 CHECK(review_version>=1);
ALTER TABLE hatri_explore_posts ADD COLUMN reviewed INTEGER NOT NULL DEFAULT 0 CHECK(reviewed IN (0,1));
CREATE INDEX hatri_discussion_review_queue ON hatri_discussion_messages(reviewed,created_at);
CREATE INDEX hatri_explore_review_queue ON hatri_explore_posts(reviewed,published_at);
CREATE TRIGGER hatri_discussion_review_reset AFTER UPDATE OF body,public_name,public_photo ON hatri_discussion_messages
WHEN NEW.body IS NOT OLD.body OR NEW.public_name IS NOT OLD.public_name OR NEW.public_photo IS NOT OLD.public_photo
BEGIN UPDATE hatri_discussion_messages SET reviewed=0,review_version=OLD.review_version+1 WHERE id=NEW.id; END;
CREATE TRIGGER hatri_explore_review_reset AFTER UPDATE OF recipe_name,recipe_mapped,caption,tags,username,etag ON hatri_explore_posts
WHEN NEW.recipe_name IS NOT OLD.recipe_name OR NEW.recipe_mapped IS NOT OLD.recipe_mapped OR NEW.caption IS NOT OLD.caption OR NEW.tags IS NOT OLD.tags OR NEW.username IS NOT OLD.username OR NEW.etag IS NOT OLD.etag
BEGIN UPDATE hatri_explore_posts SET reviewed=0,review_version=OLD.review_version+1 WHERE id=NEW.id; END;
-- Persist the Apple revocation receipt only until deletion, never the code/token.
CREATE TABLE hatri_apple_revocations (
 uid TEXT PRIMARY KEY NOT NULL, subject TEXT NOT NULL, revoked_at INTEGER NOT NULL
);
CREATE TRIGGER hatri_apple_revocation_erasure AFTER INSERT ON hatri_kitchen_erasure
BEGIN DELETE FROM hatri_apple_revocations WHERE uid=NEW.uid; END;
CREATE TRIGGER hatri_apple_revocation_guard BEFORE INSERT ON hatri_apple_revocations
WHEN EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid=NEW.uid)
BEGIN SELECT RAISE(ABORT,'kitchen_erased'); END;
