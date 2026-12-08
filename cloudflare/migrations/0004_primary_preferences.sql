-- Primary preferences are separate from the backup and deleted rehearsal.
-- Never execute a cutover merely by creating this table.
CREATE TABLE IF NOT EXISTS hatri_primary_preferences (
 uid TEXT PRIMARY KEY NOT NULL CHECK(length(uid) BETWEEN 1 AND 128),
 epoch TEXT NOT NULL CHECK(length(epoch) BETWEEN 16 AND 80),
 revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991),
 payload TEXT NOT NULL CHECK(length(CAST(payload AS BLOB)) <= 262144 AND json_valid(payload)),
 updated_at INTEGER NOT NULL CHECK(updated_at >= 0)
);
