"""Export an immutable, non-published D1 staging snapshot from the live browser audit.
No remote commands, credentials, existing table changes or publication markers.
"""
import hashlib
import json
import sqlite3
import sys
from pathlib import Path

DDL = """CREATE TABLE IF NOT EXISTS catalogue_stage (
 snapshot TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('recipe','ingredient','manifest','metadata')),
 legacy_id TEXT NOT NULL, payload TEXT NOT NULL,
 PRIMARY KEY(snapshot,kind,legacy_id)
);"""

def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False)

def sql_text(value):
    return "CAST(X'" + value.encode("utf-8").hex() + "' AS TEXT)"

def build(data):
    recipes = data["recipes"]
    ingredients = data["ingredients"]
    if not recipes or not ingredients:
        raise ValueError("empty catalogue")
    records = []
    for kind, entries, field in (("recipe", recipes, "name"), ("ingredient", ingredients, "id")):
        seen = set()
        for entry in entries:
            identity = entry[field]
            if not isinstance(identity, str) or not identity.strip() or identity in seen:
                raise ValueError("invalid or duplicate " + kind + " identity")
            seen.add(identity)
            if kind == "recipe":
                if not all(entry.get(k) for k in ("categories", "regions", "amounts", "steps", "image", "nameHi")):
                    raise ValueError("incomplete recipe: " + identity)
                if entry["diet"] not in ("vegetarian", "nonvegetarian"):
                    raise ValueError("invalid diet")
            records.append((kind, identity, canonical(entry)))
    records.append(('metadata', 'pantryGroups', canonical(data.get('pantryGroups', []))))
    records.sort()
    digest = hashlib.sha256(canonical(records).encode("utf-8")).hexdigest()
    manifest = {"format": 1, "snapshot": digest, "recipes": len(recipes), "ingredients": len(ingredients), "published": False}
    records.append(("manifest", "manifest", canonical(manifest)))
    statements = [DDL]
    for kind, identity, payload in records:
        values = ",".join(map(sql_text, (digest, kind, identity, payload)))
        statement = "INSERT INTO catalogue_stage(snapshot,kind,legacy_id,payload) VALUES (" + values + ") ON CONFLICT(snapshot,kind,legacy_id) DO NOTHING;"
        if len(statement.encode("utf-8")) > 90000:
            raise ValueError("D1 statement budget exceeded: " + identity)
        statements.append(statement)
    sql = "\n".join(statements) + "\n"
    # Verify real SQLite round-trip, repeat-import safety and isolation.
    with sqlite3.connect(":memory:") as db:
        db.execute("CREATE TABLE catalogue_versions(version INTEGER PRIMARY KEY)")
        db.executescript(sql)
        db.executescript(sql)
        actual = db.execute("SELECT kind,legacy_id,payload FROM catalogue_stage WHERE snapshot=? ORDER BY kind,legacy_id", (digest,)).fetchall()
        if actual != sorted(records) or db.execute("SELECT COUNT(*) FROM catalogue_versions").fetchone()[0] != 0:
            raise ValueError("staging round-trip or publication isolation failed")
    return manifest, sql

def main():
    data = json.load(sys.stdin)
    manifest, sql = build(data)
    if len(sys.argv) > 1:
        output = Path(sys.argv[1])
        output.mkdir(parents=True, exist_ok=True)
        # Refuse to replace an existing export.
        for name in ("catalogue-stage.sql", "catalogue.json", "manifest.json"):
            if (output / name).exists():
                raise FileExistsError(output / name)
        (output / "catalogue-stage.sql").write_text(sql, encoding="utf-8")
        (output / "catalogue.json").write_text(canonical(data) + "\n", encoding="utf-8")
        (output / "manifest.json").write_text(canonical(manifest) + "\n", encoding="utf-8")
    print(canonical(manifest))

if __name__ == "__main__":
    main()
