#!/usr/bin/env python3
"""One permanent entry point for reviewed Hatri recipe + photo batches.

Default: validate against the real local runtime and workbook, then restore all
changes. --submit uploads originals and opens one ordinary catalogue PR.
No private backend writes or workflow creation. Photos never enter Git.
"""
import argparse
import copy
import hashlib
import urllib.request
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
import functools
import http.server
import json
import os
import re
import subprocess
import shutil
import runpy
import zipfile
import sys
import tempfile
import threading
import time
import unicodedata
from datetime import datetime, timedelta, timezone
from pathlib import Path

from catalogue_photo_intake import add_photos, check_webp, digest

ROOT = Path(__file__).resolve().parents[1]
RECIPE = "src/catalogue/north-india-recipes.js"
HINDI = "src/i18n/north-india-hindi.js"
PHOTOS = "images/photos.json"
ARCHIVE = "cloudflare/catalogue-archive.json"
BOOK = "docs/Hatri_Recipe_Catalog.xlsx"
FILES = (RECIPE, HINDI, PHOTOS, ARCHIVE, BOOK, "sw.js")
CATEGORIES = set("Main Bread Rice Complete Sweet Curd Chutney Soup Snack Chaat NoCook Pickle Baked Coffee Drink".split())
MAIN_GROUPS = {"Curry", "Dal", "Dry", "With Gravy"}
HUMAN = {"Main": "Curry/dal", "Complete": "One-pot", "NoCook": "No-cook", "Pickle": "Pickle/jam"}

def require(condition, message):
    if not condition:
        raise ValueError(message)

def run(*args, capture=False, input=None):
    return subprocess.run(args, cwd=ROOT, check=True, text=True, encoding="utf-8",
                          input=input, stdout=subprocess.PIPE if capture else None).stdout

def git(*args):
    return run("git", *args, capture=True).strip()

def dump(value):
    return json.dumps(value, ensure_ascii=False, indent=2) + "\n"

def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")

def identity(s):
    return "".join(c for c in unicodedata.normalize("NFKC", s).casefold() if c.isalnum() or unicodedata.category(c).startswith("M"))

def string(s):
    return isinstance(s, str) and bool(s.strip()) and s == s.strip() and "\n" not in s and "\r" not in s

def hindi(s):
    return string(s) and bool(re.search("[\u0900-\u097f]", s)) and not s.startswith(("अंग्रेज़ी मात्रा:", "अंग्रेज़ी निर्देश:"))

def array(s, name):
    match = re.search(r"const " + re.escape(name) + r" = (\[[\s\S]*?\n\]);", s)
    require(match is not None, "Catalogue array moved: " + name)
    return match, json.loads(match[1])

def append_array(s, name, rows):
    match, old = array(s, name)
    return s[:match.start(1)] + json.dumps(old + rows, ensure_ascii=False, indent=2) + s[match.end(1):]

# Use the same installed Playwright version as the repository regression suite.
# The output comes from Hatri itself, not a second implementation of its rules.
NODE = r"""
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const origin=process.argv[1];
  const context=await browser.newContext({serviceWorkers:'block'});
  await context.route('**/*',r=>r.request().url().startsWith(origin+'/') &&
    !['image','font','media'].includes(r.request().resourceType())?r.continue():r.abort());
  const page=await context.newPage();
  await page.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:60000});
  await page.waitForFunction(()=>typeof hatriRuntimeCatalogue==='function'&&typeof MFREADY!=='undefined'&&MFREADY,{},{timeout:60000});
  const data=await page.evaluate(()=>{
    const snapshot=hatriRuntimeCatalogue();
    return {snapshot,categories: Object.keys(CLX),regions:rIds(),
      ingredientGroups:CATS.map(g=>g[0]), ingredientLabels:Object.fromEntries(Object.entries(NAME)),
      records:snapshot.recipes.map((r,i)=>({name:r.name,categories:r.categories,regions:r.regions,
        groups:r.categories.map(id=>dishGroups[id](r.name,r.categories)),course:course(r.name),
        aliases: Array.isArray(r.measured?.keywords)?r.measured.keywords:[],
        optional:r.pantry.filter(id=>id.endsWith('?')).map(id=>id.slice(0,-1))}))};
  });
  require('node:fs').writeFileSync(process.argv[2],JSON.stringify(data));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
"""

class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass

def runtime():
    handler = functools.partial(QuietHandler, directory=str(ROOT))
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, tempfile.TemporaryDirectory() as tmp:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            output = Path(tmp) / "runtime.json"
            run("node", "-e", NODE, f"http://127.0.0.1:{server.server_port}", str(output))
            return json.loads(output.read_text(encoding="utf-8"))
        finally:
            server.shutdown()
            thread.join()

def validate_photo(path, source_dir, archive_paths, hashes, paths):
    require(path not in archive_paths and path not in paths, "Photo path already exists: " + path)
    p = (source_dir / path).resolve(strict=True)
    require(p.is_relative_to(source_dir) and p.is_file(), "Photo outside batch: " + path)
    check_webp(p, path)
    from PIL import Image
    with Image.open(p) as im:
        require(not getattr(im, "is_animated", False) and 300 <= min(im.size) <= max(im.size) <= 4096,
                "Static original photo must be 300–4096 px: " + path)
    sha = digest(p)
    require(sha not in hashes, "Identical photo bytes already used: " + path)
    require(p.stat().st_size <= 5 * 1024 * 1024, "Original photo exceeds 5 MiB: " + path)
    hashes.add(sha); paths.append(path)


def validate(batch, baseline, photos, archive, source_dir, *, edits=None, photo_paths=None):
    edits = set(edits or [])
    photo_paths = photo_paths or {}
    require(isinstance(batch, dict) and set(batch) == {"format", "batchId", "ingredients", "recipes"} and batch["format"] == 1, "Expected format 1 batch")
    require(isinstance(batch["batchId"], str) and re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", batch["batchId"]) and len(batch["batchId"]) <= 60, "Invalid batchId")
    recipes, ingredients = batch["recipes"], batch["ingredients"]
    require(isinstance(recipes, list) and 1 <= len(recipes) <= 100, "Batch must contain 1–100 recipes")
    require(isinstance(ingredients, list) and len(ingredients) <= 50, "At most 50 new ingredients")
    existing = [r for r in baseline["snapshot"]["recipes"] if r["name"] not in edits]
    names = {identity(x["name"]) for x in existing}
    hindi_names = {identity(x["nameHi"]) for x in existing if x.get("nameHi")}
    slugs = {slug(x["name"]) for x in existing}
    aliases = {identity(a) for record in baseline["records"] if record["name"] not in edits for a in record.get("aliases", []) if string(a)}
    aliases -= {""}
    former_aliases = {r["name"]:{identity(a) for a in r.get("aliases",[]) if string(a)} for r in baseline["records"] if r["name"] in edits}
    former_hindi = {r["name"]:r["nameHi"] for r in baseline["snapshot"]["recipes"] if r["name"] in edits}
    ingredient_ids = {x["id"] for x in baseline["snapshot"]["ingredients"]}
    labels = {identity(x["name"]) for x in baseline["snapshot"]["ingredients"]}
    archive_paths = {r["path"] for r in archive["images"]}
    hashes = {r["sha256"] for r in archive["images"]}
    paths = []
    def photo(path):
        validate_photo(path, source_dir, archive_paths, hashes, paths)
    for i in ingredients:
        require(isinstance(i, dict) and set(i) == {"id","name","nameHi","group"}, "New ingredient fields: id,name,nameHi,group")
        iid = i["id"]
        require(isinstance(iid, str) and re.fullmatch(r"[a-z][a-z0-9]{0,49}", iid) and iid not in ingredient_ids, "Duplicate/invalid ingredient ID: " + str(iid))
        require(string(i["name"]) and identity(i["name"]) not in labels and hindi(i["nameHi"]), "Duplicate or incomplete ingredient: " + iid)
        require(i["group"] in baseline["ingredientGroups"], "Unknown ingredient group: " + str(i["group"]))
        ingredient_ids.add(iid); labels.add(identity(i["name"]))
        photo("images/ingredients/hatri-" + iid + ".webp")
    for r in recipes:
        required = {"name","nameHi","aliases","course","categories","groups","region","regions","diet","prep","cook","soak","serves","ingredients","steps","stepsHi","source","review"}
        allowed = required | {"occasion","season","appliances","extraRegions","extraCategories","origin","soakIngredient"}
        require(isinstance(r, dict) and required <= set(r) <= allowed, "Missing/unknown recipe fields")
        n = r["name"]
        require(string(n) and len(n) <= 120 and slug(n) and not slug(n).startswith("air-fryer-"), "Invalid or unsupported dish identity")
        require((n in edits or identity(n) not in names | aliases) and slug(n) not in slugs and (n in edits or slug(n) not in photos), "Duplicate name, alias or slug: " + n)
        require(hindi(r["nameHi"]) and (identity(r["nameHi"]) not in hindi_names or r["nameHi"]==former_hindi.get(n)), "Duplicate/missing Hindi title: " + n)
        require(isinstance(r["aliases"], list) and all(string(a) for a in r["aliases"]), "Aliases must be a list of strings: " + n)
        for a in r["aliases"]:
            require(bool(identity(a)) and (identity(a) not in (names|aliases) or identity(a)==identity(n) or identity(a) in former_aliases.get(n,set())), "Alias matches existing dish: " + a)
        names.add(identity(n)); slugs.add(slug(n)); hindi_names.add(identity(r["nameHi"]))
        aliases.update(identity(a) for a in r["aliases"])
        require(r["course"] in CATEGORIES | {"Side"} and r["diet"] in {"vegetarian","nonvegetarian"}, "Invalid course/diet: " + n)
        require(isinstance(r["categories"],list) and len(r["categories"])==1 and set(r["categories"])<=CATEGORIES, "Invalid categories: " + n)
        require(isinstance(r["groups"],list) and len(r["groups"])==len(r["categories"]) and all(string(g) for g in r["groups"]), "Specify subcategory per category: " + n)
        if "Main" in r["categories"]:
            require(r["groups"][r["categories"].index("Main")] in MAIN_GROUPS, "Invalid Main subcategory: " + n)
        require(string(r["region"]) and isinstance(r["regions"],list) and r["regions"] and set(r["regions"])<=set(baseline["regions"]), "Invalid regions: " + n)
        if "extraCategories" in r:
            require(r["extraCategories"] == [], "Extra browse categories are not allowed: "+n)
        if "extraRegions" in r:
            require(isinstance(r["extraRegions"],list) and set(r["extraRegions"])<=set(baseline["regions"]), "Unknown extra region: "+n)
        if "season" in r: require(r["season"] != "Winter", "Featured winter collection has a separately curated fixed inventory; use ordinary occasion tags instead")
        for key in ("occasion","origin","season","soakIngredient"):
            if key in r: require(string(r[key]), "Invalid "+key+": "+n)
        if "appliances" in r: require(isinstance(r["appliances"],list) and all(string(a) for a in r["appliances"]), "Invalid appliances: "+n)
        for key in ("prep","cook","soak","serves"):
            require(type(r[key]) is int and 0 <= r[key] <= 1440 and (key!="serves" or 1<=r[key]<=100), "Invalid " + key + ": " + n)
        require(isinstance(r["ingredients"],list) and r["ingredients"], "No measured ingredients: " + n)
        ids = set()
        for ing in r["ingredients"]:
            require(isinstance(ing,dict) and set(ing)=={"id","optional","en","hi"}, "Measured ingredient fields must be id,optional,en,hi: " + n)
            iid=ing["id"]
            require(iid in ingredient_ids and iid not in ids and type(ing["optional"]) is bool, "Unknown/duplicate ingredient or optional flag: " + str(iid))
            require(string(ing["en"]) and hindi(ing["hi"]), "Missing measured English/Hindi: " + n)
            require(not ing["optional"] or "optional" in ing["en"].lower(), "Label optional ingredient explicitly in English: " + n)
            require(ing["optional"] or not re.search(r"\boptional\b|\bif desired\b",ing["en"],re.I), "Required ingredient has optional wording: " + n)
            ids.add(iid)
        require(isinstance(r["steps"],list) and isinstance(r["stepsHi"],list) and len(r["steps"])>=2 and len(r["steps"])==len(r["stepsHi"]) and all(string(s) for s in r["steps"]) and all(hindi(s) for s in r["stepsHi"]), "Incomplete bilingual directions: " + n)
        require(string(r["source"]) and string(r["review"]), "Record actual recipe source and review evidence (do not invent a cooking test): " + n)
        require(r["review"].startswith(("cooked:","tested-source:")) and len(r["review"])>14, "Document real cooking verification or a matching tested source; leave untested recipes in draft: " + n)
        path = photo_paths.get(n, "images/" + slug(n) + ".webp")
        if path is not None: photo(path)
    require(all(any(i["id"]==row["id"] for r in recipes for row in r["ingredients"]) for i in ingredients), "Unused new ingredient")
    return paths

def authored(batch):
    rows, translations = [], []
    for r in batch["recipes"]:
        pantry = [i["id"]+("?" if i["optional"] else "") for i in r["ingredients"]]
        row = {k:r[k] for k in ("name","course","prep","cook","soak","serves","region","source")}
        row.update(browseCategory=r["categories"][0], batchId=batch["batchId"], review=r["review"], keywords=r["aliases"][:], nonveg=r["diet"]=="nonvegetarian",
                   pantry=pantry, photo=slug(r["name"])+".webp",
                   amounts={"en":[i["en"] for i in r["ingredients"]]}, steps={"en":r["steps"]})
        for k in ("occasion","season","appliances","extraRegions","extraCategories","origin","soakIngredient"):
            if k in r: row[k]=r[k]
        if "Main" in r["categories"]: row["mainGroup"]=r["groups"][r["categories"].index("Main")]
        rows.append(row)
        translations.append({"name":r["name"],"title":r["nameHi"],"amounts":[i["hi"] for i in r["ingredients"]],"steps":r["stepsHi"],"aliases":[]})
    return rows, translations

def verify_runtime(before, after, batch):
    old={r["name"]:r for r in before["snapshot"]["recipes"]}
    new={r["name"]:r for r in after["snapshot"]["recipes"]}
    records={r["name"]:r for r in after["records"]}
    require(len(new)==len(after["snapshot"]["recipes"]) and set(new)-set(old)=={r["name"] for r in batch["recipes"]} and set(old)<=set(new), "Runtime recipe count/identity mismatch")
    for n,r in old.items():
        require(new[n]==r, "Existing runtime recipe changed: " + n)
    old_ing={r["id"]:r for r in before["snapshot"]["ingredients"]}
    new_ing={r["id"]:r for r in after["snapshot"]["ingredients"]}
    require(set(new_ing)-set(old_ing)=={i["id"] for i in batch["ingredients"]}, "Runtime pantry identity mismatch")
    for iid,row in old_ing.items(): require(new_ing.get(iid)==row, "Existing pantry changed: "+iid)
    for i in batch["ingredients"]:
        rec=new_ing[i["id"]]
        require(rec["name"]==i["name"] and rec["nameHi"]==i["nameHi"] and rec["image"]=="images/ingredients/hatri-"+i["id"]+".webp", "New pantry item is incomplete: "+i["id"])
        require(any(item[0]==i["id"] for group in after["snapshot"]["pantryGroups"] for item in group[1]),"New pantry item not selectable")
    for r in batch["recipes"]:
        n=r["name"]; actual=new[n]; record=records[n]; ing=r["ingredients"]
        require(actual["nameHi"]==r["nameHi"] and actual["diet"]==r["diet"] and actual["image"]=="images/"+slug(n)+".webp", "Runtime title/diet/photo mismatch: "+n)
        require(actual["categories"]==r["categories"] and record["groups"]==r["groups"] and actual["regions"]==r["regions"], "Runtime categories/groups/regions differ: "+n+"; actual "+str((actual["categories"],record["groups"],actual["regions"])))
        require(actual["amounts"]==[i["en"] for i in ing] and actual["amountsHi"]==[i["hi"] for i in ing] and actual["steps"]==r["steps"] and actual["stepsHi"]==r["stepsHi"], "Runtime English/Hindi mismatch: "+n+" (reuse the existing translation for identical English lines)")
        require(actual["pantry"]==[i["id"]+("?" if i["optional"] else "") for i in ing], "Runtime pantry mismatch: "+n)
        require({i for i in actual["required"] if i not in {"salt","water"}}=={i["id"] for i in ing if not i["optional"] and i["id"] not in {"salt","water"}}, "Runtime mandatory readiness mismatch: "+n)
        require(actual["ingredientRows"]==[{"line":i["en"],"ids":[i["id"]],"componentRecipes":[]} for i in ing], "Runtime measured mapping mismatch: "+n)
    return new, records

def append_workbook(path, batch, after, new, records, *, edited=(), archived=(), photo_replacements=()):
    from openpyxl import load_workbook
    from openpyxl.utils import get_column_letter
    book=load_workbook(path)
    dishes, methods=book["Dish catalog"],book["Recipes"]
    require(dishes.cell(3,24).value=="First main commit" and methods.cell(3,9).value=="विधि (हिंदी)", "Workbook layout changed")
    # Read sparse workbook XML without materializing its intentional empty
    # row numbers (openpyxl.cell() would create blank rows in the saved file).
    workbook_rows=runpy.run_path(str(ROOT/"scripts/check-catalog-workbook.py"))["workbook_rows"]
    with zipfile.ZipFile(path) as archive:
        old_names={row.get("A") for sheet in ("sheet1.xml","sheet2.xml") for row in workbook_rows(archive,sheet)}
    require(not ((old_names - set(edited)) & {r["name"] for r in batch["recipes"]}), "Workbook duplicate")
    # Preserve each existing row and its original addition date; delete only an explicit archived row.
    to_remove = set(archived)
    for sheet in (dishes, methods):
        # The historical workbook intentionally has sparse row numbers. Avoid
        # materializing empty rows or shifting unrelated rows/formulas.
        remove_rows={row for (row,col),cell in sheet._cells.items() if col==1 and row>=4 and cell.value in to_remove}
        require(len(remove_rows)==len(to_remove),"Missing archive workbook row")
        for key in [key for key in sheet._cells if key[0] in remove_rows]: del sheet._cells[key]
        for row in remove_rows: sheet.row_dimensions.pop(row,None)
        for table in sheet.tables.values():
            table.ref=f"A3:{get_column_letter(sheet.max_column)}{sheet.max_row}"
            if table.autoFilter: table.autoFilter.ref=table.ref
    today=datetime.now(timezone(timedelta(hours=5,minutes=30))).date()
    def append(sheet, values):
        if values[0] in edited:
            matches=[ix for (ix,col),cell in sheet._cells.items() if ix>=4 and col==1 and cell.value==values[0]]
            require(len(matches)==1,'Missing or duplicate workbook edit row: '+values[0])
            ix=matches[0]
            for col,val in enumerate(values,1):
                if (sheet is dishes and col in (7,24)) or (sheet is methods and col==7): continue
                c=sheet.cell(ix,col); c.value=val
                if isinstance(val,str): c.data_type='s'
            return ix
        before=sheet.max_row; sheet.append(values)
        for c in sheet[before+1]:
            c._style=copy.copy(sheet.cell(before,c.column)._style)
            if isinstance(c.value,str): c.data_type="s"  # Never turn authored text into an Excel formula.
        for table in sheet.tables.values():
            # These two existing sheets each have a single catalogue table;
            # extend its range even if an older import left it stale.
            table.ref=f"A3:{get_column_letter(sheet.max_column)}{sheet.max_row}"
            if table.autoFilter: table.autoFilter.ref=table.ref
        return sheet.max_row
    for r in batch["recipes"]:
        n=r["name"]; actual=new[n]; rec=records[n]; m=actual["legacyRow"]
        required=[i["id"] for i in r["ingredients"] if not i["optional"]]
        optional=[i["id"] for i in r["ingredients"] if i["optional"]]
        label=lambda ids:", ".join(after["ingredientLabels"][i] for i in ids)
        row_index=append(dishes,[n,", ".join(HUMAN.get(c,c) for c in actual["categories"])," • ".join(rec["groups"]),Path(actual["image"]).name,label(required),label(optional),today,actual["nameHi"],rec["course"],", ".join(actual["labels"]),", ".join(actual["regions"]), "Vegetarian" if actual["diet"]=="vegetarian" else "Non-vegetarian",", ".join(m[8]),m[9],r["serves"],r["prep"],r["cook"],r["soak"],r.get("soakIngredient",""),", ".join(actual["hostel"]),actual["image"],", ".join(required),", ".join(optional),None])
        dishes.cell(row_index,7).number_format="dd mmm yyyy"
        numbered=lambda lines:"\n".join(f"{i+1}. {s}" for i,s in enumerate(lines))
        append(methods,[n,r["serves"],"\n".join(actual["amounts"]),numbered(actual["steps"]),r["source"],r["source"] if r["source"].startswith("https://") else None,None,"\n".join(actual["amountsHi"]),numbered(actual["stepsHi"])])
    for name in photo_replacements:
        dish_rows=[ix for (ix,col),cell in dishes._cells.items() if ix>=4 and col==1 and cell.value==name]
        method_rows=[ix for (ix,col),cell in methods._cells.items() if ix>=4 and col==1 and cell.value==name]
        require(len(dish_rows)==len(method_rows)==1,"Missing or duplicate photo-only workbook row: "+name)
        # Only the photo filename and path columns change; preserve method, date and provenance.
        for col,val in ((4,Path(new[name]["image"]).name),(21,new[name]["image"])):
            cell=dishes.cell(dish_rows[0],col);cell.value=val;cell.data_type="s"
    book.save(path)
    book.close()
    run(sys.executable,"scripts/check-catalog-workbook.py",input=json.dumps(after["records"],ensure_ascii=False))

def prepare(batch, source, submit=False, d1_output=None):
    baseline=runtime()
    print(f"Loaded {len(baseline['records'])} existing recipes",flush=True)
    run(sys.executable,"scripts/check-catalog-workbook.py",input=json.dumps(baseline["records"],ensure_ascii=False))
    photos=json.loads((ROOT/PHOTOS).read_text(encoding="utf-8"))
    archive=json.loads((ROOT/ARCHIVE).read_text(encoding="utf-8"))
    paths=validate(batch,baseline,photos,archive,source)
    rows,translations=authored(batch)
    frozen=tempfile.TemporaryDirectory()
    stage=Path(frozen.name)
    for path in paths:
        target=stage/path
        target.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(source/path,target)
    validate(batch,baseline,photos,archive,stage)
    backups={f:(ROOT/f).read_bytes() for f in FILES}
    success=False
    try:
        recipe=backups[RECIPE].decode()
        recipe=append_array(recipe,"NORTH_INDIA_RECIPES",rows)
        if batch["ingredients"]:
            recipe=append_array(recipe,"NORTH_INDIA_PANTRY",[[i["id"],i["name"],i["group"]] for i in batch["ingredients"]])
        (ROOT/RECIPE).write_text(recipe,encoding="utf-8")
        hi=append_array(backups[HINDI].decode(),"NORTH_INDIA_HINDI_ROWS",translations)
        if batch["ingredients"]:
            hi+="\nObject.assign(HATRI_HINDI_CATALOG.ingredients,"+json.dumps({i["name"]:i["nameHi"] for i in batch["ingredients"]},ensure_ascii=False)+");\n"
        (ROOT/HINDI).write_text(hi,encoding="utf-8")
        for row in rows: photos[slug(row["name"])]=row["photo"]
        (ROOT/PHOTOS).write_text(json.dumps(photos,ensure_ascii=False,indent=4)+"\n",encoding="utf-8")
        # Re-execute the actual registration, diet/readiness/translation and category rules.
        after=runtime()
        new,records=verify_runtime(baseline,after,batch)
        append_workbook(ROOT/BOOK,batch,after,new,records)
        if d1_output:
            # Non-published, exact runtime snapshot; existing normalization gate.
            require(not d1_output.exists(),"D1 output directory already exists")
            run(sys.executable,"scripts/stage-d1-catalogue.py",str(d1_output),input=json.dumps(after["snapshot"],ensure_ascii=False))
            run(sys.executable,"scripts/normalize-d1-catalogue.py",str(d1_output))
            print("D1 candidate generated; NOT activated",flush=True)
        if submit:
            endpoint=os.environ.get("HATRI_R2_ENDPOINT")
            require(endpoint,"Set HATRI_R2_ENDPOINT and configure the bucket-scoped local AWS profile")
            add_photos(ROOT/ARCHIVE,stage,paths,endpoint,workers=4)
            run("node","scripts/release-cache.cjs","--fix")
            run("node","scripts/release-cache.cjs","--check")
            success=True
        print(f"Validated {len(rows)} dishes, {len(batch['ingredients'])} new ingredients, {len(paths)} photos and both workbook tabs",flush=True)
    finally:
        try:
            if not success:
                for f,data in backups.items(): (ROOT/f).write_bytes(data)
        finally:
            frozen.cleanup()

def gh_json(*args):
    return json.loads(run("gh",*args,capture=True))

def wait_workflow(workflow, sha, event=None):
    for attempt in range(90):
        args=["run","list","--workflow",workflow,"--commit",sha,"--limit","10",
              "--json","databaseId,headSha,status,conclusion,event"]
        if event: args += ["--event",event]
        exact=[r for r in gh_json(*args) if r["headSha"]==sha]
        if exact:
            row=exact[0]
            if row["status"]!="completed":
                run("gh","run","watch",str(row["databaseId"]),"--interval","20","--exit-status")
            else:
                require(row["conclusion"]=="success",workflow+" failed; inspect this exact run")
            detail=gh_json("run","view",str(row["databaseId"]),"--json","headSha,status,conclusion,jobs,url")
            require(detail["headSha"]==sha and detail["status"]=="completed" and detail["conclusion"]=="success",
                    workflow+" has no exact successful run")
            job="publish" if workflow=="publish-pages.yml" else "regression"
            require(any(j["name"]==job and j["conclusion"]=="success" for j in detail["jobs"]),job+" job did not succeed")
            return detail["url"]
        if attempt==0: print("Waiting for existing "+workflow+" workflow to start",flush=True)
        time.sleep(20)
    raise ValueError("Workflow did not start for exact commit "+sha+"; inspect Actions")

LIVE_NODE = r"""
const {chromium}=require('playwright');
const fs=require('node:fs');
(async()=>{
 const batch=JSON.parse(fs.readFileSync(process.argv[1],'utf8'));
 const browser=await chromium.launch();
 try{
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
  await page.goto('https://hatri.app/',{waitUntil:'domcontentloaded',timeout:60000});
  await page.waitForFunction(()=>typeof hatriRuntimeCatalogue==='function'&&typeof MFREADY!=='undefined'&&MFREADY,{},{timeout:60000});
  const report=await page.evaluate(async batch=>{
   const all=hatriRuntimeCatalogue();
   const rows=[];
   for(const wanted of batch.recipes){
    const r=all.recipes.find(x=>x.name===wanted.name);
    if(!r||r.nameHi!==wanted.nameHi||JSON.stringify(r.amounts)!==JSON.stringify(wanted.ingredients.map(i=>i.en))||
      JSON.stringify(r.steps)!==JSON.stringify(wanted.steps)||JSON.stringify(r.stepsHi)!==JSON.stringify(wanted.stepsHi)||
      JSON.stringify(r.amountsHi)!==JSON.stringify(wanted.ingredients.map(i=>i.hi)))
      throw Error('Live recipe mismatch: '+wanted.name);
    for(const eager of [false,true]){
     const template=document.createElement('template');
     template.innerHTML=recipeImage(r.image,eager);
     const img=new Image();img.src=template.content.querySelector('img').src;
     await img.decode();if(!img.naturalWidth||!img.naturalHeight)throw Error('Photo invalid: '+wanted.name);
    }
    rows.push(r.name);
   }
   for(const wanted of batch.ingredients){
    const i=all.ingredients.find(x=>x.id===wanted.id);
    if(!i||i.nameHi!==wanted.nameHi||!i.image)throw Error('Live ingredient mismatch: '+wanted.id);
    const img=new Image();img.src=photoSrc(i.image);await img.decode();
   }
   return rows;
  },batch);
  console.log('LIVE: '+report.join(', '));
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
"""

def verify_public(pr, source):
    detail=gh_json("pr","view",str(pr),"--json","state,mergeCommit,baseRefName")
    require(detail["state"]=="MERGED" and detail["baseRefName"]=="main","PR is not merged to main")
    sha=detail["mergeCommit"]["oid"]
    print(wait_workflow("regression.yml",sha,"push"),flush=True)
    print(wait_workflow("publish-pages.yml",sha),flush=True)
    run("node","-e",LIVE_NODE,str(source/"batch.json"))
    print("Website recipe and photo checks passed. D1 activation was not performed by this command.",flush=True)


def admin_index(directory, commit, output):
    """Build a private read-model from the exact verified release artifact."""
    require(re.fullmatch(r"[a-f0-9]{40}", commit) is not None, "Invalid published commit")
    directory=Path(directory)
    audit=json.loads((directory/"validation-report.json").read_text(encoding="utf-8"))
    normalized=json.loads((directory/"normalized-verification.json").read_text(encoding="utf-8"))
    manifest=json.loads((directory/"manifest.json").read_text(encoding="utf-8"))
    require(audit.get("packageIntegrity") is True and normalized.get("sqliteVerified") is True and audit["snapshot"]==normalized["snapshot"]==manifest["snapshot"], "Unverified catalogue artifact")
    require(set(audit["sha256"])=={"catalogue.json","catalogue-stage.sql","manifest.json"} and all(digest(directory/p)==h for p,h in audit["sha256"].items()), "Artifact hash mismatch")
    data=json.loads((directory/"catalogue.json").read_text(encoding="utf-8"))
    require(len(data["recipes"])==manifest["recipes"] and len(data["ingredients"])==manifest["ingredients"],"Artifact count mismatch")
    reader=runpy.run_path(str(ROOT/"scripts/check-catalog-workbook.py"))["workbook_rows"]
    with zipfile.ZipFile(ROOT/BOOK) as book:
        dishes={r.get("A"):r for r in reader(book,"sheet1.xml")}
        methods={r.get("A"):r for r in reader(book,"sheet2.xml")}
    require(set(dishes)==set(methods)=={r["name"] for r in data["recipes"]}, "Published workbook and artifact differ")
    for r in data["recipes"]:
        row=dishes[r["name"]]; method=methods[r["name"]]; measured=r.get("measured") or {}
        r["adminMeta"]={"groups":row["C"].split(" • "),"course":row.get("I") or r["categories"][0],"region":r["legacyRow"][6],"source":measured.get("source") or method.get("E") or "","review":measured.get("review") or "","aliases":measured.get("keywords") or [],"prep":r["legacyRow"][2],"cook":r["legacyRow"][3],"soak":r["legacyRow"][4][0] if isinstance(r["legacyRow"][4],list) else r["legacyRow"][4],"serves":measured.get("serves") or int(row.get("O") or 2),"occasions":r["legacyRow"][8],"amountIds":[i["ids"] for i in r.get("ingredientRows",[])]}
    result={"format":1,"commit":commit,"snapshot":manifest["snapshot"],"recipes":[{"id":hashlib.sha256(r["name"].encode()).hexdigest(),"recipe":r} for r in data["recipes"]],"ingredients":data["ingredients"]}
    content=json.dumps(result,ensure_ascii=False,separators=(",",":")).encode("utf-8")
    require(len(content)<=24*1024*1024,"Admin index exceeds bounded read size")
    Path(output).write_bytes(content)
    print("Verified private catalogue index:",len(result["recipes"]),"recipes")


def read_admin_package(release_id, output):
    """Read only a hash-addressed frozen D1 package and its private R2 photos.
    CI supplies the existing Cloudflare token; no local AWS credentials needed.
    """
    require(re.fullmatch(r"[a-f0-9]{64}",release_id) is not None,"Invalid release ID")
    account=os.environ.get("CLOUDFLARE_ACCOUNT_ID","")
    token=os.environ.get("CLOUDFLARE_API_TOKEN","")
    require(re.fullmatch(r"[a-f0-9]{32}",account) is not None and token,"Missing existing Cloudflare authorization")
    base="https://api.cloudflare.com/client/v4/accounts/"+account
    def call(path, body=None):
        request=urllib.request.Request(base+path,data=json.dumps(body).encode() if body else None,headers={"Authorization":"Bearer "+token,"Content-Type":"application/json"})
        with urllib.request.urlopen(request,timeout=60) as response:
            data=json.load(response)
        require(data.get("success") is True,"Cloudflare read failed")
        return data["result"]
    dbs=call("/d1/database?name=hatri-db")
    require(len(dbs)==1 and dbs[0]["name"]=="hatri-db","Expected existing hatri-db")
    result=call("/d1/database/"+dbs[0]["uuid"]+"/query",{"sql":"SELECT payload FROM hatri_admin_release_packages WHERE id=?","params":[release_id]})
    require(len(result)==1 and result[0]["success"] and len(result[0]["results"])==1,"Frozen release missing")
    payload=result[0]["results"][0]["payload"]
    require(hashlib.sha256(payload.encode("utf-8")).hexdigest()==release_id,"Frozen release checksum mismatch")
    package=json.loads(payload)
    require(package.get("format")==2 and isinstance(package.get("entries"),list) and 1<=len(package["entries"])<=100,"Unsupported release candidate")
    output.mkdir(parents=True,exist_ok=False)
    (output/"package.json").write_text(payload,encoding="utf-8")
    def retrieve(entry):
        photo=entry["photo"]
        if not photo:return
        require(re.fullmatch(r"admin-drafts/[A-Za-z0-9_-]{1,128}/[a-f0-9]{64}\.webp",photo["key"]) is not None and photo["key"]=="admin-drafts/"+entry["id"]+"/"+photo["sha256"]+".webp","Invalid frozen photo key")
        target=output/(photo["sha256"]+".webp")
        require(type(photo["bytes"]) is int and 20<=photo["bytes"]<=524288,"Invalid frozen photo size")
        url=base+"/r2/buckets/hatri-admin-drafts/objects/"+urllib.parse.quote(photo["key"],safe="/")
        request=urllib.request.Request(url,headers={"Authorization":"Bearer "+token})
        with urllib.request.urlopen(request,timeout=60) as response:
            body=response.read(photo["bytes"]+1)
        require(len(body)==photo["bytes"] and hashlib.sha256(body).hexdigest()==photo["sha256"],"Frozen photo readback mismatch")
        target.write_bytes(body)
        check_webp(target,photo["key"])
    with ThreadPoolExecutor(max_workers=4) as pool:list(pool.map(retrieve,package["entries"]))
    return package


def admin_recipe(entry):
    r=entry["recipe"];m=r["releaseMeta"];ids=m["amountIds"]
    require(len(ids)==len(r["amounts"])==len(r["amountsHi"]) and all(isinstance(i,list) and len(i)==1 for i in ids),"Use one measured line per actual pantry ID")
    require(len(set(i[0] for i in ids))==len(ids),"Repeated measured pantry ID")
    raw={i.removesuffix("?"):i.endswith("?") for i in r["pantry"]}
    require(set(raw)=={i[0] for i in ids} and set(r["required"])=={i for i,o in raw.items() if not o},"Pantry / required mapping differs")
    recipe={"name":r["name"],"nameHi":r["nameHi"],"diet":r["diet"],"categories":r["categories"],"groups":m["groups"],"course":m["course"],"region":m["region"],"regions":r["regions"],"aliases":m.get("aliases",[]),"prep":m["prep"],"cook":m["cook"],"soak":m["soak"],"serves":m["serves"],"ingredients":[{"id":i[0],"optional":raw[i[0]],"en":en,"hi":hi} for i,en,hi in zip(ids,r["amounts"],r["amountsHi"])],"steps":r["steps"],"stepsHi":r["stepsHi"],"source":m["source"],"review":m["review"]}
    # Carry explicit reviewed source metadata, not derived fields from the draft.
    for k in ("occasion","season","appliances","extraRegions","extraCategories","origin","soakIngredient"):
        if k in m:recipe[k]=m[k]
    return recipe


def verify_admin_photo_entry(entry):
    """A photo-only package must contain the exact original with just its staged key changed."""
    photo=entry["photo"]; original=entry["original"]; r=entry["recipe"]
    require(isinstance(original,dict) and isinstance(photo,dict) and isinstance(photo.get("key"),str)
            and re.fullmatch(r"[a-f0-9]{64}",photo.get("sha256","")) is not None
            and photo["key"]=="admin-drafts/"+entry["id"]+"/"+photo["sha256"]+".webp"
            and photo["key"]!=original.get("image")
            and r=={**original,"image":photo["key"]},"Photo-only release contains recipe changes or lacks a staged image")
    require(bool(slug(r["name"])),"Invalid photo recipe slug")


def apply_admin_photo_changes(changes, photo_replacements):
    """Update the existing managed image without losing an earlier recipe edit."""
    for name,image in photo_replacements.items():
        prior=[x for x in changes if x["name"]==name]
        require(len(prior)<=1 and (not prior or prior[0]["operation"] in ("edit","photo")),"Invalid existing managed photo: "+name)
        if prior:prior[0]["image"]=image
        else:changes.append({"name":name,"operation":"photo","image":image})
    return changes


def verify_photo_only_runtime(old, new, old_records, records, photo_replacements):
    for name,image in photo_replacements.items():
        require(new[name]=={**old[name],"image":image} and old_records[name]==records[name],
                "Photo-only release changed recipe content or taxonomy: "+name)


def prepare_admin_release(release_id, directory):
    """One production-capable content branch; never activate D1 or bypass CI."""
    require(not git("status","--porcelain") and git("branch","--show-current")=="main","Use clean main")
    run("git","fetch","origin","main")
    require(git("rev-parse","HEAD")==git("rev-parse","origin/main"),"Main advanced; retry on current main")
    package=read_admin_package(release_id,directory)
    require(re.fullmatch(r"[a-f0-9]{40}",package["commit"]) is not None,"Invalid release base")
    run("git","merge-base","--is-ancestor",package["commit"],"HEAD")
    before=runtime()
    old={r["name"]:r for r in before["snapshot"]["recipes"]}
    old_records={r["name"]:r for r in before["records"]}
    operations={}; authored_rows=[]; additions=[]; edits=[]; archived=[]; replacements={}; photo_replacements={}; paths=[]
    photos=json.loads((ROOT/PHOTOS).read_text(encoding="utf-8"))
    archive=json.loads((ROOT/ARCHIVE).read_text(encoding="utf-8"))
    for entry in package["entries"]:
        r=entry["recipe"];name=r["name"];op=entry["operation"]
        require(op in ("add","edit","archive","photo") and name not in operations,"Invalid/repeated operation")
        operations[name]=op
        original=entry["original"]
        if op=="add":
            require(original is None and name not in old,"New recipe already present: "+name)
        else:
            require(isinstance(original,dict) and name in old and entry["id"]==hashlib.sha256(name.encode()).hexdigest(),"Stable recipe identity mismatch")
            original={k:v for k,v in original.items() if k!="adminMeta"}
            require(old[name]==original,"Published recipe changed since review; refresh draft: "+name)
        if op=="archive":
            require(not any(name in line.get("componentRecipes",[]) for rec in old.values() if rec["name"]!=name for line in rec.get("ingredientRows",[])),"Recipe is a required component: "+name)
            archived.append(name);continue
        if op=="photo":
            verify_admin_photo_entry(entry)
        else:
            reviewed=admin_recipe(entry);authored_rows.append(reviewed)
            if op=="add":additions.append(reviewed)
            else:edits.append(name)
        photo=entry["photo"]
        if photo:
            path="images/"+slug(name)+("-"+photo["sha256"][:16] if op in ("edit","photo") else "")+".webp"
            target=directory/path;target.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(directory/(photo["sha256"]+".webp"),target)
            if op=="photo":photo_replacements[name]=path
            else:replacements[name]=path
        else:
            require(op=="edit" and r["image"]==old[name]["image"],"Dedicated photo required: "+name)
            replacements[name]=None
    batch={"format":1,"batchId":"studio-"+release_id[:24],"ingredients":[],"recipes":authored_rows}
    if authored_rows:
        paths=validate(batch,before,photos,archive,directory,edits=edits,photo_paths=replacements)
    # Validate photo-only paths with the same decoding, dimensions and unique hash
    # checks as ordinary additions/edits, across every photograph in this release.
    archive_paths={r["path"] for r in archive["images"]}
    hashes={r["sha256"] for r in archive["images"]}|{digest(directory/path) for path in paths}
    for path in photo_replacements.values():
        validate_photo(path,directory,archive_paths,hashes,paths)
    backups={f:(ROOT/f).read_bytes() for f in FILES}
    try:
        source=backups[RECIPE].decode()
        if additions:
            rows,translations=authored({**batch,"recipes":additions})
            source=append_array(source,"NORTH_INDIA_RECIPES",rows)
            (ROOT/HINDI).write_text(append_array(backups[HINDI].decode(),"NORTH_INDIA_HINDI_ROWS",translations),encoding="utf-8")
            for row in rows:photos[slug(row["name"])]=row["photo"]
        match,changes=array(source,"HATRI_ADMIN_RECIPE_CHANGES")
        changes=[x for x in changes if x["name"] not in set(edits+archived)]
        for r in authored_rows:
            if r["name"] not in edits:continue
            image=replacements[r["name"]] or old[r["name"]]["image"]
            changes.append({"name":r["name"],"operation":"edit","recipe":r,"image":image})
            if replacements[r["name"]]: photos[slug(r["name"])]=Path(image).name
        for name in archived:changes.append({"name":name,"operation":"archive"})
        changes=apply_admin_photo_changes(changes,photo_replacements)
        for name,image in photo_replacements.items():photos[slug(name)]=Path(image).name
        source=source[:match.start(1)]+(json.dumps(changes,ensure_ascii=False,indent=2) if changes else "[\n]")+source[match.end(1):]
        (ROOT/RECIPE).write_text(source,encoding="utf-8")
        (ROOT/PHOTOS).write_text(json.dumps(photos,ensure_ascii=False,indent=4)+"\n",encoding="utf-8")
        after=runtime()
        new={r["name"]:r for r in after["snapshot"]["recipes"]};records={r["name"]:r for r in after["records"]}
        require(set(new)==(set(old)-set(archived))|{r["name"] for r in additions},"Unexpected catalogue identity changes")
        require(before["snapshot"]["ingredients"]==after["snapshot"]["ingredients"] and before["snapshot"]["pantryGroups"]==after["snapshot"]["pantryGroups"],"Unrequested pantry change")
        for name in old.keys()-set(edits)-set(archived)-set(photo_replacements):
            require(old[name]==new[name] and old_records[name]==records[name],"Unrequested recipe change: "+name)
        verify_photo_only_runtime(old,new,old_records,records,photo_replacements)
        for r in authored_rows:
            name=r["name"];actual=new[name];ids=r["ingredients"];expected_image=replacements[name] or old[name]["image"]
            require(actual["nameHi"]==r["nameHi"] and actual["diet"]==r["diet"] and actual["image"]==expected_image and actual["categories"]==r["categories"] and actual["regions"]==r["regions"] and records[name]["groups"]==r["groups"] and records[name]["course"]==r["course"],"Runtime classification / photo mismatch: "+name)
            require(actual["amounts"]==[i["en"] for i in ids] and actual["amountsHi"]==[i["hi"] for i in ids] and actual["steps"]==r["steps"] and actual["stepsHi"]==r["stepsHi"] and actual["pantry"]==[i["id"]+("?" if i["optional"] else "") for i in ids],"Runtime content mismatch: "+name)
            require({i for i in actual["required"] if i not in ("salt","water")}=={i["id"] for i in ids if not i["optional"] and i["id"] not in ("salt","water")} and actual["ingredientRows"]==[{"line":i["en"],"ids":[i["id"]],"componentRecipes":[]} for i in ids],"Runtime readiness / ingredient mapping mismatch: "+name)
        append_workbook(ROOT/BOOK,batch,after,new,records,edited=edits,archived=archived,photo_replacements=photo_replacements)
        if paths:
            endpoint=os.environ.get("HATRI_R2_ENDPOINT");require(endpoint,"Existing catalogue R2 credentials not configured in Actions")
            add_photos(ROOT/ARCHIVE,directory,paths,endpoint,workers=4)
        run("node","scripts/release-cache.cjs","--fix")
        run("node","scripts/release-cache.cjs","--check")
        branch="codex/studio-"+release_id[:24]
        require(not git("branch","--list",branch),"Release branch already exists; resume it")
        run("git","switch","-c",branch)
        run("git","add","--",*FILES)
        run("git","commit","-m","Hatri Studio: "+release_id[:24])
        run("git","push","-u","origin",branch)
        print("Prepared branch "+branch+"; open the ordinary PR as an authenticated GitHub user. Not live.")
    except Exception:
        # Never undo a commit already made; retain it for retry and inspection.
        if git("branch","--show-current")=="main":
            for f,data in backups.items():(ROOT/f).write_bytes(data)
        raise

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("batch",type=Path,nargs="?",help="External folder containing batch.json and images/")
    p.add_argument("--inventory",type=Path,help="Export local names, aliases, pantry IDs and taxonomy for repeatable duplicate review")
    p.add_argument("--submit",action="store_true",help="Upload originals and open a single PR from clean, current main")
    p.add_argument("--publish",action="store_true",help="With explicit authorization: submit, wait for checks, merge normally and verify public site")
    p.add_argument("--verify-live",metavar="PR",help="Verify a previously submitted merged PR and its live recipes")
    p.add_argument("--d1-output",type=Path,help="Optional non-published exact D1 snapshot output outside the checkout")
    p.add_argument("--admin-index",nargs=3,metavar=("DIRECTORY","COMMIT","OUTPUT"),help="CI only: build the private exact-release catalogue index")
    p.add_argument("--admin-release",nargs=2,metavar=("RELEASE_ID","EXTERNAL_DIRECTORY"),help="CI only: frozen Studio request to one verified content branch")
    args=p.parse_args()
    if args.admin_index:
        admin_index(*args.admin_index);return
    if args.admin_release:
        release_id,directory=args.admin_release;directory=Path(directory).resolve();require(not directory.is_relative_to(ROOT),'Use an external release directory');prepare_admin_release(release_id,directory);return
    if args.inventory:
        require(not (args.batch or args.submit or args.publish or args.verify_live or args.d1_output),"Use --inventory separately")
        output=args.inventory.resolve()
        require(not output.is_relative_to(ROOT),"Keep inventory outside the checkout")
        data=runtime()
        snap=data["snapshot"]
        rows={r["name"]:r for r in data["records"]}
        output.parent.mkdir(parents=True,exist_ok=True)
        with output.open("x",encoding="utf-8") as f:
            f.write(dump({"recipes":[{"name":r["name"],"nameHi":r["nameHi"],"aliases":rows[r["name"]]["aliases"],"categories":r["categories"],"regions":r["regions"]} for r in snap["recipes"]],
                    "ingredients":snap["ingredients"],"ingredientGroups":data["ingredientGroups"],"regions":data["regions"],"categories":data["categories"]}))
        print("Inventory exported: "+str(output))
        return
    require(args.batch is not None,"Provide an external batch directory or --inventory")
    source=args.batch.resolve(strict=True)
    if args.verify_live:
        require(not (args.submit or args.publish or args.d1_output),"Use --verify-live separately")
        verify_public(args.verify_live,source)
        return
    if args.publish: args.submit=True
    require(not source.is_relative_to(ROOT),"Keep the batch and its photos outside the repo")
    if args.d1_output: require(not args.d1_output.resolve().is_relative_to(ROOT),"Keep D1 export outside Git")
    require(not git("status","--porcelain"),"Use a clean checkout; do not overwrite other work")
    batch=json.loads((source/"batch.json").read_text(encoding="utf-8"))
    run("git","fetch","origin","main")
    require(git("rev-parse","HEAD")==git("rev-parse","origin/main"),"Start at exact current origin/main; pull first")
    if args.submit:
        run("gh","auth","status")
        require(git("branch","--show-current")=="main","Run --submit from clean main")
        branch="codex/recipe-batch-"+batch["batchId"]
        require(re.fullmatch(r"codex/recipe-batch-[a-z0-9]+(?:-[a-z0-9]+)*",branch),"Invalid batchId")
        require(not git("branch","--list",branch),"Batch branch already exists; resume that PR or use a new batch ID")
    prepare(batch,source,args.submit,args.d1_output)
    if args.submit:
        run("git","switch","-c",branch)
        run("git","add","--",*FILES)
        run("git","commit","-m",f"Add reviewed recipe batch {batch['batchId']}")
        run("git","push","-u","origin",branch)
        url=run("gh","pr","create","--base","main","--head",branch,
            "--title",f"Hatri recipe batch: {batch['batchId']}",
            "--body",f"{len(batch['recipes'])} reviewed recipes. Validated real runtime, bilingual content, pantry mappings, workbook parity and R2 read-back. Existing regression and automatic Pages release remain mandatory. D1 activation is separate.",capture=True).strip()
        print(url,flush=True)
        if args.publish:
            head=git("rev-parse","HEAD")
            print(wait_workflow("regression.yml",head,"pull_request"),flush=True)
            run("gh","pr","checks",url,"--watch","--interval","20","--fail-fast")
            run("git","fetch","origin","main")
            require(git("merge-base",head,"origin/main")==git("rev-parse","origin/main"),"Main advanced; update/revalidate this PR, do not merge stale output")
            run("gh","pr","merge",url,"--merge","--match-head-commit",head)
            verify_public(url,source)
            run("git","switch","main")
            run("git","pull","--ff-only","origin","main")
            return
        print("PR created; wait for exact PR regression, merge, and exact-main Pages publication. Not live yet.")
    else:
        print("Dry run passed; checkout restored, no remote writes.")

if __name__=="__main__":
    try: main()
    except (ValueError,OSError,subprocess.CalledProcessError) as e:
        sys.exit(f"Batch stopped: {e}")
