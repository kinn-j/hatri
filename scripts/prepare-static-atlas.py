"""Prepare static ingredient assets locally, without paid services.
Requires Pillow with WebP support, a verified release-plan.json and a reviewed
local source directory. No networking, uploads or automatic publication.
"""
import argparse
import hashlib
import json
import re
from pathlib import Path
from urllib.parse import urlsplit

LIMIT=32*1024*1024
PREFIX="/datasets/ionicam/ingredient-atlas/resolve/main/"

def prepare(plan, sources, output, revision, reviewed, image_module):
    if not re.fullmatch(r"[a-f0-9]{40}",revision):
        raise ValueError("pin the upstream commit SHA")
    sources=sources.resolve()
    output=output.resolve()
    if output.exists():
        raise ValueError("choose a new output directory")
    urls={}
    files={}
    total=0
    for entry in plan["assets"]:
        url=entry["source"]
        if url not in reviewed:
            continue
        parsed=urlsplit(url)
        if not entry["originEligible"] or parsed.scheme!="https" or parsed.netloc!="huggingface.co" or not parsed.path.startswith(PREFIX+"images/webp/512/") or parsed.query or parsed.fragment:
            raise ValueError("unapproved source URL")
        rel=parsed.path.removeprefix(PREFIX)
        if not re.fullmatch(r"images/webp/512/[a-z0-9-]+/[a-z0-9-]+\.webp",rel):
            raise ValueError("unexpected upstream path")
        source=(sources/rel).resolve()
        if not source.is_relative_to(sources) or not source.is_file() or source.stat().st_size>2*1024*1024:
            raise ValueError("missing or oversized source "+rel)
        raw=source.read_bytes()
        if hashlib.sha256(raw).hexdigest()!=reviewed[url]:
            raise ValueError("reviewed source hash mismatch")
        import io
        with image_module.open(io.BytesIO(raw)) as img:
            if img.format!="WEBP" or img.width<1 or img.height<1 or img.width>1024 or img.height>1024 or getattr(img,"n_frames",1)!=1:
                raise ValueError("unexpected image format or dimensions")
            img.load()
            img.thumbnail((320,320))
            buf=io.BytesIO()
            img.save(buf,format="WEBP",quality=82,method=6)
            encoded=buf.getvalue()
        with image_module.open(io.BytesIO(encoded)) as check:
            check.load()
        digest=hashlib.sha256(encoded).hexdigest()
        key="images/ingredient-atlas/"+digest+".webp"
        if key not in files:
            total+=len(encoded)
            if total>LIMIT:raise ValueError("static image budget exceeded")
            files[key]=encoded
        urls[url]=key
    if set(urls)!=set(reviewed):
        raise ValueError("review list contains unknown URL")
    output.mkdir(parents=True)
    for key,content in files.items():
        dest=output/key
        dest.parent.mkdir(parents=True,exist_ok=True)
        dest.write_bytes(content)
    manifest={"upstreamRevision":revision,"license":"CC0-1.0","urls":urls,"bytes":total,"uniqueFiles":len(files),"sourceHashes":reviewed}
    (output/"ingredient-atlas-static.json").write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print(json.dumps({"mapped":len(urls),"uniqueFiles":len(files),"bytes":total}))
    return manifest

def main():
    p=argparse.ArgumentParser()
    p.add_argument("release_plan",type=Path)
    p.add_argument("sources",type=Path)
    p.add_argument("review",type=Path,help="JSON mapping reviewed original URL to SHA256 of pinned source bytes")
    p.add_argument("revision")
    p.add_argument("output",type=Path)
    args=p.parse_args()
    from PIL import Image
    prepare(json.loads(args.release_plan.read_text(encoding="utf-8")),args.sources,args.output,args.revision,json.loads(args.review.read_text(encoding="utf-8")),Image)
if __name__=="__main__":
    main()
