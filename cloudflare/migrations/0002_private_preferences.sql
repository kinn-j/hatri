-- Additive, private per-account preference store. No catalogue changes.
CREATE TABLE IF NOT EXISTS hatri_private_preferences (
  uid TEXT PRIMARY KEY NOT NULL CHECK(length(uid) BETWEEN 1 AND 128),
  revision INTEGER NOT NULL CHECK(revision BETWEEN 1 AND 9007199254740991),
  payload TEXT NOT NULL CHECK(length(CAST(payload AS BLOB)) <= 262144 AND json_valid(payload)),
  updated_at INTEGER NOT NULL CHECK(updated_at >= 0)
);
