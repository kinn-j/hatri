"""Compile a private Studio export into a new, non-published normalized catalogue.

Requires a current independently verified base catalogue.json and Pillow.
Does not mutate Git, D1, R2, the Excel workbook, or the running application.
"""
import argparse
import base64
import csv
import hashlib
import importlib.util
import io
import json
import re
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
def load(name):
    spec = importlib.util.spec_from_file_location(name, ROOT / "scripts" / (name + ".py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module
stage = load("stage-d1-catalogue")
normalize = load("normalize-d1-catalogue")
def sha(data):
    return hashlib.sha256(data).hexdigest()
def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
def compile_candidate(bundle, base):
    from PIL import Image
    payload = bundle["payload"]
    if not isinstance(payload, str) or sha(payload.encode()) != bundle["id"]:
        raise ValueError("package integrity mismatch")
    package = json.loads(payload)
    prior, _ = stage.build(base)
    if package["format"] != 1 or package["snapshot"] != prior["snapshot"]:
        raise ValueError("base snapshot mismatch; reconcile against the current catalogue")
    entries = package["entries"]
    if not isinstance(entries, list) or not 1 <= len(entries) <= 20:
        raise ValueError("invalid package count")
    names = {r["name"].casefold() for r in base["recipes"]}
    slugs = {slug(r["name"]) for r in base["recipes"]}
    paths = {r["image"] for r in base["recipes"] if r.get("image")}
    categories = {x for r in base["recipes"] for x in r["categories"]}
    regions = {x for r in base["recipes"] for x in r["regions"]}
    ingredients = {i["id"] for i in base["ingredients"]}
    images = {}
    recipes = []
    hashes = set()
    for entry in entries:
        recipe, photo = entry["recipe"], entry["photo"]
        key = recipe["name"].casefold()
        path = "images/" + slug(recipe["name"]) + ".webp"
        if key in names or slug(recipe["name"]) in slugs or path in paths or recipe["image"] != path or photo["path"] != path:
            raise ValueError("duplicate identity or image path")
        if not set(recipe["categories"]) <= categories or not set(recipe["regions"]) <= regions:
            raise ValueError("unknown category or region")
        pantry = [x.removesuffix("?") for x in recipe["pantry"]]
        required = [x for x in recipe["pantry"] if not x.endswith("?")]
        if len(set(pantry)) != len(pantry) or not set(pantry) <= ingredients or set(required) != set(recipe["required"]):
            raise ValueError("invalid ingredient mapping")
        if len(recipe["amounts"]) != len(recipe["amountsHi"]) or len(recipe["steps"]) != len(recipe["stepsHi"]) or not recipe["steps"] or not recipe["amounts"]:
            raise ValueError("incomplete bilingual content")
        if [r["line"] for r in recipe["ingredientRows"]] != recipe["amounts"] or {i for r in recipe["ingredientRows"] for i in r["ids"]} != set(pantry):
            raise ValueError("invalid measured mapping")
        row = recipe["legacyRow"]
        if row[0] != recipe["name"] or row[5] != recipe["pantry"] or recipe["measured"]["amounts"]["en"] != recipe["amounts"] or recipe["measured"]["steps"]["en"] != recipe["steps"]:
            raise ValueError("derived runtime metadata mismatch")
        data = base64.b64decode(bundle["images"][photo["sha256"]], validate=True)
        if sha(data) != photo["sha256"] or len(data) != photo["bytes"] or len(data) > 524288 or photo["sha256"] in hashes:
            raise ValueError("photo checksum, size or duplicate mismatch")
        with Image.open(io.BytesIO(data)) as img:
            if img.format != "WEBP" or img.size != (photo["width"], photo["height"]) or not 300 <= min(img.size) <= max(img.size) <= 1200 or getattr(img, "is_animated", False):
                raise ValueError("photo decode or dimensions mismatch")
            img.load()
        names.add(key); slugs.add(slug(recipe["name"])); paths.add(path); hashes.add(photo["sha256"])
        images[path] = data
        recipes.append(recipe)
    if set(bundle["images"]) != hashes:
        raise ValueError("unexpected image payload")
    combined = {**base, "recipes": [*base["recipes"], *recipes]}
    manifest, staging_sql = stage.build(combined)
    normalized_sql, rollback_sql, report = normalize.build(combined, manifest)
    return combined, manifest, staging_sql, normalized_sql, rollback_sql, report, images, recipes

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("package", type=Path)
    parser.add_argument("base_catalogue", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.output.exists():
        raise FileExistsError(args.output)
    bundle = json.loads(args.package.read_text(encoding="utf-8"))
    base = json.loads(args.base_catalogue.read_text(encoding="utf-8"))
    combined, manifest, staging, normalized, rollback, report, images, recipes = compile_candidate(bundle, base)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=args.output.parent) as temp:
        work = Path(temp) / "candidate"
        work.mkdir()
        for name, value in (("catalogue.json", combined), ("manifest.json", manifest), ("normalized-verification.json", report)):
            (work / name).write_text(stage.canonical(value) + "\n", encoding="utf-8")
        for name, value in (("catalogue-stage.sql", staging), ("catalogue-normalized.sql", normalized), ("catalogue-rollback.sql", rollback)):
            (work / name).write_text(value, encoding="utf-8")
        for path, content in images.items():
            target = work / path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(content)
        def safe_cell(value):
            return "'" + value if value.startswith(("=", "+", "-", "@", "\t", "\r")) else value
        with (work / "new-recipes.csv").open("w", encoding="utf-8-sig", newline="") as stream:
            writer = csv.writer(stream)
            writer.writerow(["Name", "Hindi", "Categories", "Regions", "Diet", "Pantry IDs", "Required IDs", "Amounts", "Amounts Hindi", "Steps", "Steps Hindi", "Photo"])
            for recipe in recipes:
                values = [recipe[k] if isinstance(recipe[k], str) else "\n".join(recipe[k]) for k in ("name", "nameHi", "categories", "regions", "diet", "pantry", "required", "amounts", "amountsHi", "steps", "stepsHi", "image")]
                writer.writerow([safe_cell(v) for v in values])
        work.rename(args.output)
    print(json.dumps({"snapshot": manifest["snapshot"], "newRecipes": len(recipes), "activationReady": False, "published": False}))
if __name__ == "__main__":
    main()
