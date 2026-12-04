-- Additive foundation; not connected to production clients.
CREATE TABLE ingredients (
  id TEXT PRIMARY KEY NOT NULL,
  name_en TEXT NOT NULL,
  name_hi TEXT NOT NULL,
  image_key TEXT
);
CREATE TABLE recipes (
  id TEXT PRIMARY KEY NOT NULL,
  legacy_name TEXT NOT NULL UNIQUE,
  name_en TEXT NOT NULL,
  name_hi TEXT NOT NULL,
  diet TEXT NOT NULL CHECK (diet IN ('vegetarian','nonvegetarian')),
  method_en TEXT NOT NULL,
  method_hi TEXT NOT NULL,
  image_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  updated_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE recipe_ingredients (
  recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  position INTEGER NOT NULL CHECK (position >= 0),
  ingredient_id TEXT REFERENCES ingredients(id),
  component_recipe_id TEXT REFERENCES recipes(id),
  quantity_en TEXT NOT NULL,
  quantity_hi TEXT NOT NULL,
  optional INTEGER NOT NULL CHECK (optional IN (0,1)),
  CHECK ((ingredient_id IS NOT NULL) <> (component_recipe_id IS NOT NULL)),
  PRIMARY KEY (recipe_id,position)
);
CREATE TABLE categories (id TEXT PRIMARY KEY NOT NULL, name_en TEXT NOT NULL, name_hi TEXT NOT NULL);
CREATE TABLE regions (id TEXT PRIMARY KEY NOT NULL, name_en TEXT NOT NULL, name_hi TEXT NOT NULL);
CREATE TABLE recipe_categories (
  recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  category_id TEXT NOT NULL REFERENCES categories(id),
  PRIMARY KEY (recipe_id,category_id)
);
CREATE TABLE recipe_regions (
  recipe_id TEXT NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  region_id TEXT NOT NULL REFERENCES regions(id),
  PRIMARY KEY (recipe_id,region_id)
);
CREATE TABLE catalogue_versions (
  version INTEGER PRIMARY KEY CHECK (version > 0),
  manifest_key TEXT NOT NULL UNIQUE,
  published_at TEXT NOT NULL
);
CREATE INDEX recipe_ingredient_lookup ON recipe_ingredients(ingredient_id);
CREATE INDEX recipe_category_lookup ON recipe_categories(category_id);
CREATE INDEX recipe_region_lookup ON recipe_regions(region_id);
CREATE INDEX recipe_status_lookup ON recipes(status,updated_at);
