-- Optional, consent-gated activity on D1. No legacy records imported.
CREATE TABLE IF NOT EXISTS hatri_activity_consent (
 uid TEXT NOT NULL CHECK(length(uid) BETWEEN 1 AND 128),
 client_id TEXT NOT NULL CHECK(length(client_id)=36),
 enabled INTEGER NOT NULL CHECK(enabled IN (0,1)),
 updated_at INTEGER NOT NULL CHECK(updated_at>=0),
 PRIMARY KEY(uid,client_id)
);
CREATE TABLE IF NOT EXISTS hatri_activity_events (
 uid TEXT NOT NULL,
 session_id TEXT NOT NULL CHECK(length(session_id)=36),
 sequence INTEGER NOT NULL CHECK(sequence BETWEEN 1 AND 150),
 client_id TEXT NOT NULL,
 event TEXT NOT NULL CHECK(event IN ('page_view','recipe_search','profile_open','filters_open','filters_apply','category_select','pantry_browse','pantry_edit','cart_add','cart_edit','decide','mode_change','recipe_open')),
 surface TEXT NOT NULL CHECK(surface IN ('recipes','pantry','plan','order','kitchen','winter','christmas')),
 detail TEXT NOT NULL CHECK(length(detail)<=110 AND (event='recipe_open' OR detail='')),
 created_at INTEGER NOT NULL CHECK(created_at>=0),
 PRIMARY KEY(uid,session_id,sequence),
 FOREIGN KEY(uid,client_id) REFERENCES hatri_activity_consent(uid,client_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS hatri_activity_owner_time ON hatri_activity_events(uid,created_at);
CREATE INDEX IF NOT EXISTS hatri_activity_expiry ON hatri_activity_events(created_at);
CREATE TABLE IF NOT EXISTS hatri_activity_budget (
 id INTEGER PRIMARY KEY CHECK(id=1),
 day INTEGER NOT NULL CHECK(day>=0),
 used INTEGER NOT NULL CHECK(used BETWEEN 1 AND 1000)
);
CREATE TRIGGER IF NOT EXISTS hatri_activity_consent_fence_insert
BEFORE INSERT ON hatri_activity_consent
WHEN EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid=NEW.uid)
BEGIN SELECT RAISE(ABORT,'kitchen_erased'); END;
CREATE TRIGGER IF NOT EXISTS hatri_activity_consent_fence_update
BEFORE UPDATE ON hatri_activity_consent
WHEN EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid=NEW.uid)
BEGIN SELECT RAISE(ABORT,'kitchen_erased'); END;
CREATE TRIGGER IF NOT EXISTS hatri_activity_event_guard
BEFORE INSERT ON hatri_activity_events
WHEN EXISTS(SELECT 1 FROM hatri_kitchen_erasure WHERE uid=NEW.uid)
 OR NOT EXISTS(SELECT 1 FROM hatri_activity_consent WHERE uid=NEW.uid AND client_id=NEW.client_id AND enabled=1)
BEGIN SELECT RAISE(ABORT,'activity_forbidden'); END;
CREATE TRIGGER IF NOT EXISTS hatri_activity_account_erasure
AFTER INSERT ON hatri_kitchen_erasure
BEGIN
 DELETE FROM hatri_activity_events WHERE uid=NEW.uid;
 DELETE FROM hatri_activity_consent WHERE uid=NEW.uid;
END;
