"""Append the regional vegetarian batch to both committed workbook tabs."""
import copy
import json
import subprocess
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
BOOK = ROOT / "docs" / "Hatri_Recipe_Catalog.xlsx"
MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
ET.register_namespace("", MAIN)

node = r'''
const fs=require('fs'),vm=require('vm'),path=require('path');
const ctx={};vm.runInNewContext(fs.readFileSync(path.join(process.cwd(),'src/catalogue/regional-vegetarian-recipes.js'),'utf8')+';globalThis.rows=REGIONAL_VEGETARIAN_RECIPES;',ctx);
const hi={};vm.runInNewContext(fs.readFileSync(path.join(process.cwd(),'src/i18n/hindi-catalog.js'),'utf8'),hi);
vm.runInNewContext(fs.readFileSync(path.join(process.cwd(),'src/catalogue/regional-vegetarian-recipes.js'),'utf8'),hi);
vm.runInNewContext(fs.readFileSync(path.join(process.cwd(),'src/i18n/regional-vegetarian-hindi.js'),'utf8'),hi);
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

def append_catalog_rows(xml_bytes):
    root = ET.fromstring(xml_bytes)
    data = root.find(f"{{{MAIN}}}sheetData")
    existing = list(data.findall(f"{{{MAIN}}}row"))
    next_row = max(int(r.attrib.get("r", "0")) for r in existing) + 1
    template = existing[-1]
    templates = {"".join(c for c in cell.attrib.get("r", "") if c.isalpha()): cell
                 for cell in template.findall(f"{{{MAIN}}}c")}
    for item in recipes:
        row = copy.deepcopy(template)
        row.set("r", str(next_row))
        for child in list(row):
            row.remove(child)
        values = {
            "A": item["name"], "B": item["course"], "C": item["photo"],
            "D": ", ".join(item["pantry"]), "E": "Regional recipe reference", "F": "46373",
            "G": item["title"], "H": item["course"], "I": item["region"],
            "J": f"{item['region']}, Indian", "K": "Vegetarian", "L": "Daily",
            "N": item["serves"], "O": item["prep"], "P": item["cook"], "Q": item["soak"],
            "R": "See measured method", "T": "images/" + item["photo"], "U": ", ".join(item["pantry"])
        }
        for col, value in values.items():
            row.append(text_cell(f"{col}{next_row}", value, templates.get(col)))
        data.append(row)
        next_row += 1
    dimension = root.find(f"{{{MAIN}}}dimension")
    if dimension is not None:
        end = dimension.attrib.get("ref", "A1").split(":")[-1]
        letters = "".join(c for c in end if c.isalpha()) or "W"
        dimension.set("ref", f"A1:{letters}{next_row - 1}")
    return ET.tostring(root, encoding="utf-8", xml_declaration=True)

def append_method_rows(xml_bytes):
    root = ET.fromstring(xml_bytes)
    data = root.find(f"{{{MAIN}}}sheetData")
    existing = list(data.findall(f"{{{MAIN}}}row"))
    next_row = max(int(r.attrib.get("r", "0")) for r in existing) + 1
    template = existing[-1]
    templates = {"".join(c for c in cell.attrib.get("r", "") if c.isalpha()): cell
                 for cell in template.findall(f"{{{MAIN}}}c")}
    for item in recipes:
        row = copy.deepcopy(template)
        row.set("r", str(next_row))
        for child in list(row):
            row.remove(child)
        values = {
            "A": item["name"], "B": item["serves"], "C": "\n".join(item["amounts"]),
            "D": "\n".join(f"{i + 1}. {step}" for i, step in enumerate(item["steps"])),
            "E": "Regional recipe reference", "F": "https://www.incredibleindia.gov.in/",
            "H": "\n".join(item["amountsHi"]),
            "I": "\n".join(f"{i + 1}. {step}" for i, step in enumerate(item["stepsHi"]))
        }
        for col, value in values.items():
            row.append(text_cell(f"{col}{next_row}", value, templates.get(col)))
        data.append(row)
        next_row += 1
    dimension = root.find(f"{{{MAIN}}}dimension")
    if dimension is not None:
        dimension.set("ref", f"A1:I{next_row - 1}")
    return ET.tostring(root, encoding="utf-8", xml_declaration=True)

with zipfile.ZipFile(BOOK, "r") as zin:
    parts = {name: zin.read(name) for name in zin.namelist()}
parts["xl/worksheets/sheet1.xml"] = append_catalog_rows(parts["xl/worksheets/sheet1.xml"])
parts["xl/worksheets/sheet2.xml"] = append_method_rows(parts["xl/worksheets/sheet2.xml"])
tmp = BOOK.with_suffix(".xlsx.tmp")
with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as zout:
    for name, data in parts.items():
        zout.writestr(name, data)
tmp.replace(BOOK)
print(f"Appended {len(recipes)} regional vegetarian recipes to both workbook tabs.")
