-- Isolated synthetic rehearsal only; never changes the existing backup.
CREATE TABLE IF NOT EXISTS hatri_primary_rehearsal (
 uid TEXT PRIMARY KEY NOT NULL CHECK(length(uid) BETWEEN 1 AND 128),
 revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991),
 payload TEXT,
 deleted INTEGER NOT NULL DEFAULT 0 CHECK(deleted IN (0,1)),
 CHECK((deleted=1 AND payload IS NULL) OR
       (deleted=0 AND payload IS NOT NULL AND length(CAST(payload AS BLOB))<=262144 AND json_valid(payload)))
);
