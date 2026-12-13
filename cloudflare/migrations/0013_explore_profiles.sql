-- Additive account-wide display names; no change to existing photo objects.
CREATE TABLE IF NOT EXISTS hatri_explore_profiles (
 uid TEXT PRIMARY KEY CHECK(length(uid) BETWEEN 1 AND 128),
 custom_name TEXT NOT NULL CHECK(length(custom_name)<=40),
 display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 1 AND 40)
);
CREATE TRIGGER IF NOT EXISTS hatri_explore_profile_guard BEFORE INSERT ON hatri_explore_profiles
WHEN EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid=NEW.uid)
BEGIN SELECT RAISE(ABORT,'explore_profile_denied'); END;
CREATE TRIGGER IF NOT EXISTS hatri_explore_profile_update_guard BEFORE UPDATE ON hatri_explore_profiles
WHEN NEW.uid<>OLD.uid OR EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid=NEW.uid)
BEGIN SELECT RAISE(ABORT,'explore_profile_denied'); END;
CREATE TRIGGER IF NOT EXISTS hatri_explore_profile_erasure AFTER INSERT ON hatri_kitchen_erasure
BEGIN DELETE FROM hatri_explore_profiles WHERE uid=NEW.uid; END;
