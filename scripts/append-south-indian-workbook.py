"""Append the new South Indian batch to both committed workbook tabs.

This is deliberately narrow: it preserves every existing ZIP part and only
adds rows to sheet1.xml and sheet2.xml using inline strings, so shared-string
indices and unrelated workbook formatting remain untouched.
"""
import copy
import json
import subprocess
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
BOOK = ROOT / "docs" / "Hatri_Recipe_Catalog.xlsx"
MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
NS = {"m": MAIN}
ET.register_namespace("", MAIN)

node = r'''
const fs=require('fs'),vm=require('vm'),path=require('path');
const ctx={};vm.runInNewContext(fs.readFileSync(path.join(process.cwd(),'src/catalogue/south-indian-recipes.js'),'utf8')+';globalThis.rows=SOUTH_INDIAN_RECIPES;',ctx);
const hi={};vm.runInNewContext(fs.readFileSync(path.join(process.cwd(),'src/i18n/hindi-catalog.js'),'utf8'),hi);
vm.runInNewContext(fs.readFileSync(path.join(process.cwd(),'src/catalogue/south-indian-recipes.js'),'utf8'),hi);
vm.runInNewContext(fs.readFileSync(path.join(process.cwd(),'src/i18n/south-indian-hindi.js'),'utf8'),hi);
process.stdout.write(JSON.stringify(ctx.rows.map(r=>({name:r.name,region:r.region,course:r.course,photo:r.photo,serves:r.serves,prep:r.prep,cook:r.cook,soak:r.soak,pantry:r.pantry,amounts:r.amounts.en,steps:r.steps.en,title:hi.HATRI_HINDI_CATALOG.titles[r.name],amountsHi:r.amounts.en.map(x=>hi.HATRI_HINDI_CATALOG.amounts[x]),stepsHi:r.steps.en.map(x=>hi.HATRI_HINDI_CATALOG.steps[x])}))));
'''
recipes = json.loads(subprocess.check_output(["node", "-e", node], cwd=ROOT, text=True))

def text_cell(ref, value, template=None):
    cell = ET.Element(f"{{{MAIN}}}c", {"r": ref, "t": "inlineStr"})
    if template is not None and "s" in template.attrib:
        cell.set("s", template.attrib["s"])
    inline = ET.SubElement(cell, f"{{{MAIN}}}is")
    t = ET.SubElement(inline, f"{{{MAIN}}}t")
    t.text = "" if value is None else str(value)
    return cell

def append_rows(xml_bytes, rows):
    root = ET.fromstring(xml_bytes)
    sheet_data = root.find(f"{{{MAIN}}}sheetData")
    existing = list(sheet_data.findall(f"{{{MAIN}}}row"))
    next_row = max(int(r.attrib.get("r", "0")) for r in existing) + 1
    template = existing[-1]
    by_col = {"A": "name", "B": "course", "C": "photo", "D": "ingredients", "E": "", "F": "date", "G": "title", "H": "course", "I": "region", "J": "regions", "K": "diet", "L": "occasion", "M": "", "N": "serves", "O": "prep", "P": "cook", "Q": "soak", "R": "See measured method", "T": "photoPath", "U": "pantry", "V": "", "W": ""}
    template_cells = {"".join(ch for ch in c.attrib.get("r", "") if ch.isalpha()): c for c in template.findall(f"{{{MAIN}}}c")}
    for item in rows:
        row = copy.deepcopy(template)
        row.set("r", str(next_row))
        for child in list(row):
            row.remove(child)
        region_tags = f"{item['region']}, South Indian"
        values = {
            "name": item["name"], "course": item["course"], "photo": item["photo"],
            "ingredients": ", ".join(item["pantry"]), "date": "46373", "title": item["title"],
            "region": item["region"], "regions": region_tags, "diet": "Vegetarian", "occasion": "Daily",
            "serves": item["serves"], "prep": item["prep"], "cook": item["cook"], "soak": item["soak"],
            "photoPath": "images/" + item["photo"], "pantry": ", ".join(item["pantry"])
        }
        for col, key in by_col.items():
            if not key: continue
            val = values.get(key, key)
            row.append(text_cell(f"{col}{next_row}", val, template_cells.get(col)))
        sheet_data.append(row)
        next_row += 1
    dim = root.find(f"{{{MAIN}}}dimension")
    if dim is not None:
        ref = dim.attrib.get("ref", "A1")
        end = ref.split(":")[-1]
        letters = "".join(ch for ch in end if ch.isalpha()) or "W"
        dim.set("ref", f"A1:{letters}{next_row-1}")
    return ET.tostring(root, encoding="utf-8", xml_declaration=True)

with zipfile.ZipFile(BOOK, "r") as zin:
    parts = {name: zin.read(name) for name in zin.namelist()}
parts["xl/worksheets/sheet1.xml"] = append_rows(parts["xl/worksheets/sheet1.xml"], recipes)

def append_method_rows(xml_bytes):
    root = ET.fromstring(xml_bytes)
    sheet_data = root.find(f"{{{MAIN}}}sheetData")
    existing = list(sheet_data.findall(f"{{{MAIN}}}row"))
    next_row = max(int(r.attrib.get("r", "0")) for r in existing) + 1
    template = existing[-1]
    template_cells = {"".join(ch for ch in c.attrib.get("r", "") if ch.isalpha()): c for c in template.findall(f"{{{MAIN}}}c")}
    for item in recipes:
        row = copy.deepcopy(template)
        row.set("r", str(next_row))
        for child in list(row): row.remove(child)
        values = {"A": item["name"], "B": item["serves"], "C": "\n".join(item["amounts"]), "D": "\n".join(f"{i+1}. {step}" for i, step in enumerate(item["steps"])), "E": "Regional recipe reference", "F": "https://www.tamilnadutourism.com/blog/south-indian-food-recipes", "H": "\n".join(item["amountsHi"]), "I": "\n".join(f"{i+1}. {step}" for i, step in enumerate(item["stepsHi"]))}
        for col, val in values.items(): row.append(text_cell(f"{col}{next_row}", val, template_cells.get(col)))
        sheet_data.append(row); next_row += 1
    dim = root.find(f"{{{MAIN}}}dimension")
    if dim is not None: dim.set("ref", f"A1:I{next_row-1}")
    return ET.tostring(root, encoding="utf-8", xml_declaration=True)

parts["xl/worksheets/sheet2.xml"] = append_method_rows(parts["xl/worksheets/sheet2.xml"])
tmp = BOOK.with_suffix(".xlsx.tmp")
with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zout:
    for name, data in parts.items(): zout.writestr(name, data)
tmp.replace(BOOK)
print(f"Appended {len(recipes)} South Indian recipes to both workbook tabs.")
