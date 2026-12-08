-- Additive. Apply before enabling the primary API. No open fence is created.
-- SQLite triggers also guard writes from old/in-flight Worker code.
CREATE TABLE IF NOT EXISTS hatri_primary_write_fence (
 epoch TEXT PRIMARY KEY NOT NULL CHECK(length(epoch) BETWEEN 16 AND 80),
 state TEXT NOT NULL CHECK(state IN ('open','closed'))
);
CREATE TABLE IF NOT EXISTS hatri_primary_daily_budget (
 id INTEGER PRIMARY KEY CHECK(id=1),
 day INTEGER NOT NULL CHECK(day>=0),
 used INTEGER NOT NULL CHECK(used BETWEEN 1 AND 500)
);
CREATE TRIGGER IF NOT EXISTS hatri_primary_insert_fence
BEFORE INSERT ON hatri_primary_preferences
WHEN NOT EXISTS (SELECT 1 FROM hatri_primary_write_fence WHERE epoch=NEW.epoch AND state='open')
BEGIN SELECT RAISE(ABORT,'primary_fence_closed'); END;
CREATE TRIGGER IF NOT EXISTS hatri_primary_update_fence
BEFORE UPDATE ON hatri_primary_preferences
WHEN NEW.uid<>OLD.uid OR NEW.epoch<>OLD.epoch OR NOT EXISTS
 (SELECT 1 FROM hatri_primary_write_fence WHERE epoch=OLD.epoch AND state='open')
BEGIN SELECT RAISE(ABORT,'primary_fence_closed'); END;
-- Closing an epoch is terminal. A new epoch is a separate operator decision.
CREATE TRIGGER IF NOT EXISTS hatri_primary_fence_terminal
BEFORE UPDATE ON hatri_primary_write_fence
WHEN NEW.epoch<>OLD.epoch OR (OLD.state='closed' AND NEW.state<>'closed')
BEGIN SELECT RAISE(ABORT,'primary_fence_terminal'); END;
CREATE TRIGGER IF NOT EXISTS hatri_primary_fence_no_delete
BEFORE DELETE ON hatri_primary_write_fence
BEGIN SELECT RAISE(ABORT,'primary_fence_terminal'); END;
-- Reject INSERT OR REPLACE too, even if recursive_triggers is off.
CREATE TRIGGER IF NOT EXISTS hatri_primary_fence_no_replace
BEFORE INSERT ON hatri_primary_write_fence
WHEN EXISTS(SELECT 1 FROM hatri_primary_write_fence WHERE epoch=NEW.epoch)
BEGIN SELECT RAISE(ABORT,'primary_fence_terminal'); END;
