#!/usr/bin/env python3
"""Upload local, reviewed WebPs to the existing private R2 catalogue bucket.
No Git binary commits, no deletes, no manifest or production database edits.
Requires Pillow and AWS CLI v2, and locally configured bucket-scoped credentials.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile
from PIL import Image

BUCKET = "hatri-catalogue"
ROOT = Path(__file__).resolve().parents[2]
BATCH = Path(__file__).resolve().parent
SAFE_NAME = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*\.webp$")

def sha(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()

def inventory(photo_dir, archive, plan):
    allowed = {
        r["photoPath"]: r["name"] for r in plan["rows"]
        if r.get("status") != "duplicate-hold"
    }
    existing_paths = {r["path"] for r in archive["images"]}
    existing_hashes = {r["sha256"] for r in archive["images"]}
    seen = set()
    rows = []
    for p in sorted(photo_dir.iterdir()):
        if not p.is_file() or p.is_symlink() or not SAFE_NAME.fullmatch(p.name):
            raise ValueError(f"Unexpected or unsafe photo input: {p.name}")
        keypath = "images/" + p.name
        if keypath not in allowed or keypath in existing_paths:
            raise ValueError(f"Photo has no eligible new dish or conflicts with live path: {keypath}")
        size = p.stat().st_size
        if not 0 < size <= 524288:
            raise ValueError(f"Photo must be at most 512 KiB: {p.name}")
        with Image.open(p) as im:
            if im.format != "WEBP" or getattr(im, "n_frames", 1) != 1:
                raise ValueError(f"Expected a single-frame WebP: {p.name}")
            w,h = im.size
            if min(w,h) < 300 or max(w,h) > 1600:
                raise ValueError(f"Invalid image dimensions: {p.name}: {w}x{h}")
            im.load()
        digest = sha(p)
        if digest in existing_hashes or digest in seen:
            raise ValueError(f"Duplicate photo bytes: {p.name}")
        seen.add(digest)
        rows.append({"path":keypath,"bytes":size,"sha256":digest,
                     "key":"catalogue/sha256/"+digest+".webp"})
    if not rows:
        raise ValueError("No reviewed images supplied")
    return rows

def transfer(rows, photo_dir, endpoint):
    if not re.fullmatch(r"https://[a-z0-9]+\.r2\.cloudflarestorage\.com",endpoint):
        raise ValueError("Use the Cloudflare account R2 S3 HTTPS endpoint")
    prefix = ["aws","--endpoint-url",endpoint,"--no-cli-pager","s3api"]
    with tempfile.TemporaryDirectory() as tmp:
        target = Path(tmp)/"readback.webp"
        for row in rows:
            source = photo_dir/Path(row["path"]).name
            if source.stat().st_size != row["bytes"] or sha(source) != row["sha256"]:
                raise RuntimeError("Source changed after validation: "+str(source))
            result = subprocess.run(prefix+["put-object","--bucket",BUCKET,
                "--key",row["key"],"--body",str(source),"--content-type","image/webp",
                "--if-none-match","*"],capture_output=True,text=True)
            if result.returncode and "PreconditionFailed" not in result.stderr:
                raise RuntimeError("Conditional R2 upload failed: "+row["path"]+"; check credentials and AWS CLI v2")
            subprocess.run(prefix+["get-object","--bucket",BUCKET,"--key",row["key"],
                str(target)],check=True,stdout=subprocess.DEVNULL)
            if target.stat().st_size != row["bytes"] or sha(target) != row["sha256"]:
                raise RuntimeError("R2 read-back mismatch: "+row["path"])
            target.unlink()
            print("Verified:",row["path"],flush=True)

def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("photos",type=Path,help="External directory containing only reviewed named WebPs")
    ap.add_argument("--report",required=True,type=Path,help="New external JSON report; never replaces live archive")
    ap.add_argument("--upload",action="store_true",help="Actually upload and verify; default is local check")
    ap.add_argument("--endpoint",default=os.environ.get("HATRI_R2_ENDPOINT",""))
    args = ap.parse_args()
    photo_dir=args.photos.resolve()
    report=args.report.resolve()
    if photo_dir.is_relative_to(ROOT) or report.is_relative_to(ROOT):
        ap.error("Keep photo binaries and intake report outside the repository")
    if report.exists():
        ap.error("Refusing to overwrite an existing report")
    plan=json.loads((BATCH/"plan.json").read_text(encoding="utf-8"))
    archive=json.loads((ROOT/"cloudflare/catalogue-archive.json").read_text(encoding="utf-8"))
    rows=inventory(photo_dir,archive,plan)
    if args.upload:
        transfer(rows,photo_dir,args.endpoint.rstrip("/"))
    with report.open("x",encoding="utf-8") as f:
        json.dump({"status":"r2-readback-verified" if args.upload else "local-check-only",
                   "images":rows},f,indent=2)
    print(f"{len(rows)} images checked; no live catalogue changes.")

if __name__=="__main__":
    main()
