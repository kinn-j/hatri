"""Offline release planning. No credentials, network, remote writes or image copies."""
import argparse
import hashlib
import json
import re
from pathlib import Path
from urllib.parse import urlsplit

def read(directory, name):
    return json.loads((directory / name).read_text(encoding="utf-8"))

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def identities(rows, key):
    result = {row[key]: row for row in rows}
    if len(result) != len(rows):
        raise ValueError("duplicate identity")
    return result

def delta(before, after):
    return {"added": sorted(after.keys()-before.keys()),
            "removed": sorted(before.keys()-after.keys()),
            "changed": sorted(k for k in before.keys()&after.keys() if before[k]!=after[k])}

def plan(data, manifest, audit, normalized, previous=None):
    snapshot = manifest["snapshot"]
    if not re.fullmatch("[0-9a-f]{64}", snapshot) or any(r["snapshot"] != snapshot for r in (audit, normalized)):
        raise ValueError("snapshot mismatch")
    if audit.get("packageIntegrity") is not True or normalized.get("sqliteVerified") is not True:
        raise ValueError("unverified package")
    recipes, ingredients = identities(data["recipes"], "name"), identities(data["ingredients"], "id")
    if (len(recipes),len(ingredients)) != (manifest["recipes"],manifest["ingredients"]):
        raise ValueError("count mismatch")
    if (normalized["counts"]["catalog_v_recipes"],normalized["counts"]["catalog_v_ingredients"]) != (len(recipes),len(ingredients)):
        raise ValueError("normalized count mismatch")
    external = {}
    for kind, rows in (("recipe", recipes), ("ingredient", ingredients)):
        for identity, row in rows.items():
            url = row.get("image")
            if not isinstance(url,str) or not url.startswith("https://"):
                continue
            external.setdefault(url, []).append({"kind":kind,"id":identity})
    assets = []
    for url, refs in sorted(external.items()):
        parsed = urlsplit(url)
        # This is an inventory, not permission to download. Restrict a later
        # downloader to explicitly reviewed origins and reject credentials.
        eligible = (parsed.scheme == "https" and parsed.netloc == "huggingface.co"
                    and parsed.path.startswith("/datasets/ionicam/ingredient-atlas/resolve/main/images/")
                    and not parsed.query and not parsed.fragment)
        assets.append({"source":url,"references":refs,
                       "candidateKey":"ingredients/"+hashlib.sha256(url.encode("utf-8")).hexdigest()+".webp",
                       "originEligible":eligible,"licenseVerified":False,
                       "decodeVerified":False,"approvedForCopy":False})
    comparison = None
    if previous is not None:
        comparison = {"recipes":delta(identities(previous["recipes"],"name"),recipes),
                      "ingredients":delta(identities(previous["ingredients"],"id"),ingredients),
                      "pantryGroupsChanged":previous.get("pantryGroups",[])!=data.get("pantryGroups",[])}
    findings = audit.get("findingCounts",{})
    blocking = {k:v for k,v in findings.items() if k!="external_image" and v}
    # Actual initial import consumed 88,729 writes for 29,728 logical rows.
    # Estimate only: current schema indexes, retries and concurrent usage matter.
    counts = normalized["counts"]
    return {"snapshot":snapshot,"recipes":len(recipes),"ingredients":len(ingredients),
            "logicalRows":sum(counts.values()),"comparison":comparison,
            "externalReferences":sum(len(a["references"]) for a in assets),
            "distinctExternalImages":len(assets),"assets":assets,
            "blockingContentFindings":blocking,"activationReady":False,
            "remoteWritesPerformed":False,
            "requiredGates":["review catalogue delta","check D1 write allowance and backup",
                "import new snapshot only if changed","verify exact remote row hashes",
                "verify image licenses and decoding before copying",
                "pin verified snapshot and test runtime parity","retain previous snapshot for rollback"]}

def main():
    p=argparse.ArgumentParser()
    p.add_argument("directory",type=Path)
    p.add_argument("--previous",type=Path,help="previous verified catalogue.json for local comparison")
    args=p.parse_args()
    directory=args.directory
    data=read(directory,"catalogue.json")
    manifest=read(directory,"manifest.json")
    audit=read(directory,"validation-report.json")
    normalized=read(directory,"normalized-verification.json")
    for name,digest in audit["sha256"].items():
        if name not in ("catalogue.json","catalogue-stage.sql","manifest.json") or sha(directory/name)!=digest:
            raise ValueError("package hash mismatch")
    if set(audit["sha256"])!={"catalogue.json","catalogue-stage.sql","manifest.json"}:
        raise ValueError("incomplete package hashes")
    result=plan(data,manifest,audit,normalized,json.loads(args.previous.read_text(encoding="utf-8")) if args.previous else None)
    result["fileHashes"]={name:sha(directory/name) for name in ("catalogue-normalized.sql","catalogue-rollback.sql","normalized-verification.json")}
    with (directory/"release-plan.json").open("x",encoding="utf-8") as f:
        json.dump(result,f,ensure_ascii=False,indent=2)
    print(json.dumps({k:v for k,v in result.items() if k not in ("assets","comparison")},ensure_ascii=False))

if __name__=="__main__":
    main()
