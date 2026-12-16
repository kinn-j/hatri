-- Explicit per-message opt-in. Never backfill older anonymous comments.
ALTER TABLE hatri_discussion_messages ADD COLUMN public_name TEXT CHECK(public_name IS NULL OR length(public_name) BETWEEN 1 AND 60);
ALTER TABLE hatri_discussion_messages ADD COLUMN public_photo TEXT CHECK(public_photo IS NULL OR length(public_photo) BETWEEN 1 AND 512);
