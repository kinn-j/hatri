-- Isolated, versioned catalogue. Existing eight foundation tables remain untouched.
CREATE TABLE IF NOT EXISTS catalog_v_snapshots (
 snapshot TEXT PRIMARY KEY, manifest TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS catalog_v_recipes (
 snapshot TEXT NOT NULL REFERENCES catalog_v_snapshots(snapshot), id TEXT NOT NULL,
 name TEXT NOT NULL, name_hi TEXT NOT NULL, diet TEXT NOT NULL CHECK(diet IN ('vegetarian','nonvegetarian')),
 payload TEXT NOT NULL, PRIMARY KEY(snapshot,id), UNIQUE(snapshot,name)
);
CREATE TABLE IF NOT EXISTS catalog_v_ingredients (
 snapshot TEXT NOT NULL REFERENCES catalog_v_snapshots(snapshot), id TEXT NOT NULL,
 payload TEXT NOT NULL, PRIMARY KEY(snapshot,id)
);
CREATE TABLE IF NOT EXISTS catalog_v_tags (
 snapshot TEXT NOT NULL REFERENCES catalog_v_snapshots(snapshot), kind TEXT NOT NULL CHECK(kind IN ('category','region')),
 id TEXT NOT NULL, PRIMARY KEY(snapshot,kind,id)
);
CREATE TABLE IF NOT EXISTS catalog_v_recipe_tags (
 snapshot TEXT NOT NULL, recipe_id TEXT NOT NULL, kind TEXT NOT NULL, tag_id TEXT NOT NULL,
 PRIMARY KEY(snapshot,recipe_id,kind,tag_id),
 FOREIGN KEY(snapshot,recipe_id) REFERENCES catalog_v_recipes(snapshot,id),
 FOREIGN KEY(snapshot,kind,tag_id) REFERENCES catalog_v_tags(snapshot,kind,id)
);
CREATE TABLE IF NOT EXISTS catalog_v_links (
 snapshot TEXT NOT NULL, recipe_id TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('pantry','required','measured')),
 position INTEGER NOT NULL, ordinal INTEGER NOT NULL, ingredient_id TEXT, component_id TEXT,
 optional INTEGER CHECK(optional IN (0,1)), line TEXT,
 CHECK((ingredient_id IS NOT NULL) <> (component_id IS NOT NULL)),
 PRIMARY KEY(snapshot,recipe_id,kind,position,ordinal),
 FOREIGN KEY(snapshot,recipe_id) REFERENCES catalog_v_recipes(snapshot,id),
 FOREIGN KEY(snapshot,ingredient_id) REFERENCES catalog_v_ingredients(snapshot,id),
 FOREIGN KEY(snapshot,component_id) REFERENCES catalog_v_recipes(snapshot,id)
);
CREATE INDEX IF NOT EXISTS catalog_v_tag_lookup ON catalog_v_recipe_tags(snapshot,kind,tag_id);
CREATE INDEX IF NOT EXISTS catalog_v_ingredient_lookup ON catalog_v_links(snapshot,ingredient_id);
