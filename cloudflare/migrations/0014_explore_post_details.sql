-- Existing photo posts are mapped recipes with no caption or tags.
ALTER TABLE hatri_explore_posts ADD COLUMN recipe_mapped INTEGER NOT NULL DEFAULT 1 CHECK(recipe_mapped IN (0,1));
ALTER TABLE hatri_explore_posts ADD COLUMN caption TEXT NOT NULL DEFAULT '' CHECK(length(caption)<=500);
ALTER TABLE hatri_explore_posts ADD COLUMN tags TEXT NOT NULL DEFAULT '[]' CHECK(json_valid(tags) AND json_type(tags)='array' AND json_array_length(tags)<=5);
