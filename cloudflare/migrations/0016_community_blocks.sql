-- Private cross-surface block relationships, never public account identifiers.
CREATE TABLE IF NOT EXISTS hatri_community_blocks (
 blocker TEXT NOT NULL CHECK(length(blocker) BETWEEN 1 AND 128),
 blocked TEXT NOT NULL CHECK(length(blocked) BETWEEN 1 AND 128 AND blocked<>blocker),
 created_at INTEGER NOT NULL,
 PRIMARY KEY(blocker,blocked)
);
CREATE INDEX IF NOT EXISTS hatri_community_blocks_target ON hatri_community_blocks(blocked);
CREATE TRIGGER IF NOT EXISTS hatri_community_blocks_guard BEFORE INSERT ON hatri_community_blocks
WHEN EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid IN (NEW.blocker,NEW.blocked))
 OR ((SELECT count(*) FROM hatri_community_blocks WHERE blocker=NEW.blocker)>=200
 AND NOT EXISTS(SELECT 1 FROM hatri_community_blocks WHERE blocker=NEW.blocker AND blocked=NEW.blocked))
BEGIN SELECT RAISE(ABORT,'community_block_denied'); END;
CREATE TRIGGER IF NOT EXISTS hatri_community_blocks_erasure AFTER INSERT ON hatri_kitchen_erasure
BEGIN DELETE FROM hatri_community_blocks WHERE blocker=NEW.uid OR blocked=NEW.uid; END;
