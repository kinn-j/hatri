-- Additive, isolated editorial drafts. Never modifies a published snapshot.
CREATE TABLE IF NOT EXISTS hatri_admin_drafts (
 id TEXT PRIMARY KEY NOT NULL,
 revision INTEGER NOT NULL CHECK(revision>0),
 payload TEXT NOT NULL CHECK(json_valid(payload)),
 updated_at INTEGER NOT NULL,
 updated_by TEXT NOT NULL
);

-- Frozen release candidates. Only a validated draft revision can enter a package.
CREATE TABLE IF NOT EXISTS hatri_admin_release_packages (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=64),
 snapshot TEXT NOT NULL CHECK(length(snapshot)=64),
 payload TEXT NOT NULL CHECK(json_valid(payload)),
 created_at INTEGER NOT NULL
);
