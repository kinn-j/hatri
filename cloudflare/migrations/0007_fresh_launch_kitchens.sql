-- Fresh-launch kitchen storage. Additive; no legacy data is copied or erased.
CREATE TABLE IF NOT EXISTS hatri_kitchens (
 uid TEXT PRIMARY KEY NOT NULL CHECK(length(uid) BETWEEN 1 AND 128),
 revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991),
 payload TEXT NOT NULL CHECK(length(CAST(payload AS BLOB)) <= 262144 AND json_valid(payload)),
 updated_at INTEGER NOT NULL CHECK(updated_at>=0)
);
CREATE TABLE IF NOT EXISTS hatri_kitchen_daily_budget (
 id INTEGER PRIMARY KEY CHECK(id=1),
 day INTEGER NOT NULL CHECK(day>=0),
 used INTEGER NOT NULL CHECK(used BETWEEN 1 AND 5000)
);
