"""Build a versioned D1 import from a verified package; no credentials or network.
All source fields remain in payloads; normalized links are a derived index.
"""
import hashlib
import importlib.util
import json
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("stage", ROOT / "scripts/stage-d1-catalogue.py")
stage = importlib.util.module_from_spec(spec)
spec.loader.exec_module(stage)
canonical = stage.canonical
SCHEMA = (ROOT / "cloudflare/catalogue-versioned.sql").read_text(encoding="utf-8")
TABLES = ("catalog_v_snapshots", "catalog_v_recipes", "catalog_v_ingredients", "catalog_v_tags", "catalog_v_recipe_tags", "catalog_v_links")

def recipe_id(name):
    return hashlib.sha256(name.encode("utf-8")).hexdigest()

def literal(value):
    if value is None:
        return "NULL"
    if isinstance(value, int):
        return str(value)
    return stage.sql_text(value)

def build(data, manifest):
    expected, _ = stage.build(data)
    if expected != manifest:
        raise ValueError("invalid manifest")
    snap = manifest["snapshot"]
    names = {r["name"]: recipe_id(r["name"]) for r in data["recipes"]}
    ids = {i["id"] for i in data["ingredients"]}
    rows = {table: [] for table in TABLES}
    rows[TABLES[0]].append((snap, canonical({"manifest": manifest, "pantryGroups": data.get("pantryGroups", [])})))
    tags = set()
    for i in data["ingredients"]:
        rows[TABLES[2]].append((snap, i["id"], canonical(i)))
    for r in data["recipes"]:
        name, rid = r["name"], names[r["name"]]
        rows[TABLES[1]].append((snap, rid, name, r["nameHi"], r["diet"], canonical(r)))
        for kind, key in (("category", "categories"), ("region", "regions")):
            for tag in sorted(set(r[key])):
                tags.add((snap, kind, tag))
                rows[TABLES[4]].append((snap, rid, kind, tag))
        def link(kind, pos, ordinal, raw, optional, line=None):
            if raw in ("samosa", "readymadesamosa") and "Samosa" in names and name != "Samosa":
                ingredient, component = None, names["Samosa"]
            elif raw in ids:
                ingredient, component = raw, None
            else:
                raise ValueError("unknown ingredient: " + name + ": " + raw)
            rows[TABLES[5]].append((snap, rid, kind, pos, ordinal, ingredient, component, optional, line))
        for pos, raw in enumerate(r.get("pantry", [])):
            link("pantry", pos, 0, raw.removesuffix("?"), int(raw.endswith("?")))
        for pos, raw in enumerate(r.get("required", [])):
            link("required", pos, 0, raw, 0)
        for pos, row in enumerate(r.get("ingredientRows", [])):
            for ordinal, raw in enumerate(row["ids"]):
                # Measured lines retain the complete authored text; do not infer
                # optional status from an ambiguous phrase. Pantry/required
                # links preserve the existing exact readiness semantics.
                link("measured", pos, ordinal, raw, None, row["line"])
    rows[TABLES[3]] = sorted(tags)
    statements = [SCHEMA]
    for table in TABLES:
        for row in rows[table]:
            statement = "INSERT INTO " + table + " VALUES (" + ",".join(map(literal,row)) + ") ON CONFLICT DO NOTHING;"
            if len(statement.encode("utf-8")) > 90000:
                raise ValueError("statement exceeds budget")
            statements.append(statement)
    sql = "\n".join(statements) + "\n"
    rollback = "\n".join("DELETE FROM " + t + " WHERE snapshot=" + literal(snap) + ";" for t in reversed(TABLES)) + "\n"
    def read(db):
        return {t: sorted(db.execute("SELECT * FROM " + t + " WHERE snapshot=?", (snap,)).fetchall(), key=canonical) for t in TABLES}
    expected_rows = {t: sorted(v,key=canonical) for t,v in rows.items()}
    with sqlite3.connect(":memory:") as db:
        db.execute("PRAGMA foreign_keys=ON")
        db.executescript((ROOT / "cloudflare/migrations/0001_catalogue.sql").read_text(encoding="utf-8"))
        db.executescript(sql)
        db.executescript(sql)
        if read(db) != expected_rows or db.execute("PRAGMA foreign_key_check").fetchall():
            raise ValueError("normalized round trip failed")
        db.execute("INSERT INTO catalog_v_snapshots VALUES('previous','{}')")
        db.executescript(rollback)
        if any(read(db).values()) or db.execute("SELECT snapshot FROM catalog_v_snapshots").fetchall() != [("previous",)]:
            raise ValueError("snapshot rollback failed")
        if db.execute("SELECT COUNT(*) FROM catalogue_versions").fetchone()[0]:
            raise ValueError("unexpected publication")
    counts = {t:len(v) for t,v in rows.items()}
    # Remote queries are read-only; compare every exported row, not just counts.
    queries = {t:"SELECT * FROM "+t+" WHERE snapshot="+literal(snap)+" ORDER BY "+",".join(str(i+1) for i in range(len(v[0])))+";" for t,v in rows.items() if v}
    hashes = {t:hashlib.sha256(canonical(v).encode("utf-8")).hexdigest() for t,v in expected_rows.items()}
    return sql, rollback, {"snapshot":snap,"counts":counts,"rowHashes":hashes,"queries":queries,"activationReady":False,"sqliteVerified":True}

def main():
    directory = Path(sys.argv[1])
    data = json.loads((directory/"catalogue.json").read_text(encoding="utf-8"))
    manifest = json.loads((directory/"manifest.json").read_text(encoding="utf-8"))
    sql, rollback, report = build(data, manifest)
    for name,content in (("catalogue-normalized.sql",sql),("catalogue-rollback.sql",rollback),("normalized-verification.json",canonical(report)+"\n")):
        with (directory/name).open("x",encoding="utf-8") as f:
            f.write(content)
    print(canonical({k:v for k,v in report.items() if k!="queries"}))

if __name__ == "__main__":
    main()
