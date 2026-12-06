"""Verify local staging package, report content gaps, and rehearse rollback.
No remote writes or credentials. Review findings block activation, not package creation.
"""
import hashlib
import importlib.util
import json
import os
import sqlite3
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("stage", ROOT / "scripts/stage-d1-catalogue.py")
stage = importlib.util.module_from_spec(spec)
spec.loader.exec_module(stage)

def verify(directory, root=ROOT):
    directory = Path(directory)
    data = json.loads((directory / "catalogue.json").read_text(encoding="utf-8"))
    manifest = json.loads((directory / "manifest.json").read_text(encoding="utf-8"))
    sql = (directory / "catalogue-stage.sql").read_text(encoding="utf-8")
    expected, rebuilt = stage.build(data)
    if manifest != expected or sql != rebuilt:
        raise ValueError("package manifest or SQL does not match catalogue")
    recipes, ingredients = data["recipes"], data["ingredients"]
    ids = {i["id"] for i in ingredients}
    names = {r["name"] for r in recipes}
    findings = []
    external_assets = {}
    component_links = []
    def issue(kind, identity, detail):
        findings.append({"kind": kind, "identity": identity, "detail": detail})
    def hindi(value):
        return isinstance(value, str) and any("\u0900" <= c <= "\u097f" for c in value)
    def image(identity, value):
        if not isinstance(value, str) or not value:
            issue("missing_image", identity, value)
        elif value.startswith("https://"):
            issue("external_image", identity, value)
            external_assets.setdefault(value, []).append(identity)
        else:
            relative = value.removeprefix("./").split("?", 1)[0]
            target = (root / relative).resolve()
            if not target.is_relative_to(root.resolve()) or not target.is_file() or not relative.startswith("images/"):
                issue("missing_image", identity, value)
    for ingredient in ingredients:
        identity = ingredient["id"]
        if not hindi(ingredient.get("nameHi")):
            issue("ingredient_hindi", identity, ingredient.get("name"))
        image(identity, ingredient.get("image"))
    for recipe in recipes:
        name = recipe["name"]
        if not hindi(recipe.get("nameHi")):
            issue("recipe_hindi", name, "title")
        for field in ("amounts", "steps"):
            translated = recipe.get(field + "Hi") or []
            if len(translated) != len(recipe[field]):
                issue("recipe_hindi", name, field + " length mismatch")
            for index, source in enumerate(recipe[field]):
                if index >= len(translated) or not hindi(translated[index]):
                    issue("recipe_hindi", name, {"field": field, "index": index, "source": source})
        image(name, recipe.get("image"))
        for field in ("pantry", "required"):
            for raw in recipe.get(field, []):
                identity = raw.removesuffix("?")
                if identity not in ids:
                    issue("unresolved_ingredient", name, {"field": field, "id": identity})
        for index, row in enumerate(recipe.get("ingredientRows", [])):
            if not row.get("ids"):
                issue("unresolved_measured_row", name, {"index": index, "line": row.get("line")})
            for identity in row.get("ids", []):
                if identity not in ids:
                    issue("unresolved_ingredient", name, {"field": "ingredientRows", "id": identity})
                if identity in ("samosa", "readymadesamosa"):
                    if row.get("componentRecipes") == ["Samosa"] and "Samosa" in names and name != "Samosa":
                        component_links.append({"recipe": name, "row": index, "target": "Samosa"})
                    else:
                        issue("component_review", name, {"target": "Samosa", "exists": "Samosa" in names})
    for group in data.get("pantryGroups", []):
        for item in group[1]:
            if item[0] not in ids:
                issue("pantry_group_reference", group[0], item[0])
    # Rehearse removing only the newly staged snapshot, leaving another version intact.
    with sqlite3.connect(":memory:") as db:
        db.executescript(stage.DDL)
        db.execute("CREATE TABLE catalogue_versions(version INTEGER PRIMARY KEY)")
        db.execute("INSERT INTO catalogue_versions VALUES(1)")
        db.execute("INSERT INTO catalogue_stage VALUES('previous','manifest','manifest','{}')")
        db.executescript(sql)
        count = db.execute("SELECT COUNT(*) FROM catalogue_stage WHERE snapshot=?", (manifest["snapshot"],)).fetchone()[0]
        if count != len(recipes) + len(ingredients) + 2:
            raise ValueError("unexpected staging row count")
        db.execute("DELETE FROM catalogue_stage WHERE snapshot=?", (manifest["snapshot"],))
        if db.execute("SELECT snapshot FROM catalogue_stage").fetchall() != [("previous",)] or db.execute("SELECT version FROM catalogue_versions").fetchall() != [(1,)]:
            raise ValueError("rollback isolation failed")
    counts = {}
    for finding in findings:
        counts[finding["kind"]] = counts.get(finding["kind"], 0) + 1
    image_plan = [{"source": url, "identities": sorted(set(identities)),
                   "proposedKey": "ingredients/" + hashlib.sha256(url.encode("utf-8")).hexdigest() + ".webp"}
                  for url, identities in sorted(external_assets.items())]
    report = {"distinctExternalImages": len(image_plan), "externalImagePlan": image_plan,
              "componentLinks": component_links,
              "snapshot": manifest["snapshot"], "commit": os.environ.get("HATRI_EXPORT_COMMIT"),
              "recipes": len(recipes), "ingredients": len(ingredients), "stagingRows": count,
              "packageIntegrity": True, "sqliteRollback": True, "activationReady": False,
              "contentReviewRequired": bool(findings), "findingCounts": counts, "findings": findings,
              "remainingGates": ["normalized schema mapping", "remote D1 round-trip", "image decoding", "production activation and rollback"],
              "sha256": {name: hashlib.sha256((directory / name).read_bytes()).hexdigest()
                         for name in ("catalogue.json", "catalogue-stage.sql", "manifest.json")}}
    (directory / "validation-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return report

if __name__ == "__main__":
    report = verify(Path(sys.argv[1]))
    print(json.dumps({k: v for k, v in report.items() if k not in ("findings", "externalImagePlan", "componentLinks")}, ensure_ascii=False))
