-- Additive, isolated editorial drafts. Never modifies a published snapshot.
CREATE TABLE IF NOT EXISTS hatri_admin_drafts (
 id TEXT PRIMARY KEY NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>0),
 payload TEXT NOT NULL CHECK(json_valid(payload)),
 updated_at INTEGER NOT NULL,
 updated_by TEXT NOT NULL
);
