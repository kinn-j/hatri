"""Prepare an isolated rehearsal import. Never use this format for production."""
import importlib.util
import json
import sys
from pathlib import Path

def load(name):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(name+".py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

normal = load("normalize-d1-catalogue")
remote = load("verify-remote-d1")

def prepare(directory):
    read = lambda name: json.loads((directory/name).read_text(encoding="utf-8"))
    sql, _, report = normal.build(read("catalogue.json"), read("manifest.json"))
    if report != read("normalized-verification.json") or sql != (directory/"catalogue-normalized.sql").read_text(encoding="utf-8"):
        raise ValueError("Catalogue differs from verified package")
    # Explore queries the recipe name index. Keep all runtime tables searchable.
    # Only the two derived, verification-only relations need compact storage.
    import sqlite3
    statements = [normal.SCHEMA, """CREATE TABLE IF NOT EXISTS hatri_rehearsal_links (
        snapshot TEXT NOT NULL REFERENCES catalog_v_snapshots(snapshot),
        part INTEGER NOT NULL, payload TEXT NOT NULL, imported TEXT NOT NULL,
        PRIMARY KEY(snapshot,part));"""]
    writes = 0
    part = 0
    with sqlite3.connect(":memory:") as db:
        db.executescript(sql)
        for table in normal.TABLES:
            rows = db.execute("SELECT * FROM "+table).fetchall()
            if table not in remote.PACKED:
                for row in rows:
                    statements.append("INSERT INTO "+table+" VALUES ("+",".join(map(normal.literal,row))+");")
                writes += len(rows)*(3 if table=="catalog_v_recipes" else 2)
                continue
            # Hex literals keep SQL safe. Bound each statement below D1's size limit.
            chunk = []
            size = 0
            for row in rows:
                length = len(normal.canonical(row).encode("utf-8"))+1
                if chunk and size+length>42000:
                    statements.append(pack(report["snapshot"],part,table,chunk))
                    part += 1
                    chunk, size = [], 0
                chunk.append(row)
                size += length
            if chunk:
                statements.append(pack(report["snapshot"],part,table,chunk))
                part += 1
    writes += 2*part
    if writes>10000 or not part or any(len(line.encode("utf-8"))>90000 for line in statements):
        raise ValueError("Rehearsal exceeds import budget")
    print("Estimated data and index writes:", writes)
    return "\n".join(statements)+"\n"

def pack(snapshot, part, table, rows):
    values = (snapshot, part, normal.canonical({"table":table,"rows":rows}))
    return "INSERT INTO hatri_rehearsal_links VALUES ("+",".join(map(normal.literal,values))+",date('now'));"

if __name__=="__main__":
    directory = Path(sys.argv[1])
    (directory/"ios-rehearsal.sql").write_text(prepare(directory),encoding="utf-8")
