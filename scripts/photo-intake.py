#!/usr/bin/env python3
"""Trusted-main photo intake. Candidate commits and ZIPs are data, never code."""
import argparse
import hashlib
import io
import json
import os
import re
import stat
import subprocess
import urllib.request
import zipfile
from pathlib import Path
from urllib.parse import urlsplit

from PIL import Image

BUCKET = "hatri-catalogue"
REVIEW = "https://hatri-catalogue-review.kinjangid09.workers.dev"
MAX_PHOTOS = 120
MAX_IMAGE = 512 * 1024
MAX_ZIP = 64 * 1024 * 1024
HASH = re.compile(r"[0-9a-f]{64}")
PHOTO = re.compile(r"images/(?:ingredients/)?[a-z0-9][a-z0-9-]*\.webp")
ATTACH = re.compile(r"https://github\.com/user-attachments/files/[0-9]+/[A-Za-z0-9_.-]+\.zip")

def sha(data):
    return hashlib.sha256(data).hexdigest()

def indexed(archive):
    if archive.get("format") != 1 or not isinstance(archive.get("images"), list):
        raise ValueError("Invalid catalogue archive")
    result = {}
    for row in archive["images"]:
        if row["path"] in result:
            raise ValueError("Repeated catalogue path")
        result[row["path"]] = row
    return result

def additions(before, after):
    old, new = indexed(before), indexed(after)
    if any(new.get(path) != row for path, row in old.items()):
        raise ValueError("Intake permits additions only; no replacements or deletions")
    rows = [row for path, row in new.items() if path not in old]
    if not 1 <= len(rows) <= MAX_PHOTOS:
        raise ValueError("Batch must contain 1–120 new images")
    hashes = {r["sha256"] for r in old.values()}
    for row in rows:
        if set(row) != {"path", "bytes", "sha256", "key"}:
            raise ValueError("Unexpected new manifest fields")
        digest = row["sha256"]
        if (not isinstance(digest, str) or not HASH.fullmatch(digest)
                or not PHOTO.fullmatch(row["path"])
                or type(row["bytes"]) is not int or not 0 < row["bytes"] <= MAX_IMAGE
                or row["key"] != "catalogue/sha256/" + digest + ".webp"
                or digest in hashes):
            raise ValueError("Invalid or repeated new image: " + row["path"])
        hashes.add(digest)
    return sorted(rows, key=lambda row: row["path"])

def read_exact(row, data):
    if len(data) != row["bytes"] or sha(data) != row["sha256"]:
        raise ValueError("Image checksum mismatch: " + row["path"])
    return data

def validate_zip(path, rows, output):
    if path.stat().st_size > MAX_ZIP:
        raise ValueError("ZIP too large")
    expected = {"photos/" + row["path"].removeprefix("images/"): row for row in rows}
    prepared = {}
    with zipfile.ZipFile(path) as archive:
        members = archive.infolist()
        names = [member.filename for member in members]
        if len(names) != len(expected) or set(names) != set(expected):
            raise ValueError("ZIP must contain exactly the expected photos; no scripts or extra files")
        for member in members:
            row = expected[member.filename]
            kind = stat.S_IFMT(member.external_attr >> 16)
            if (member.is_dir() or kind not in (0, stat.S_IFREG)
                    or member.flag_bits & 1 or member.file_size != row["bytes"]):
                raise ValueError("Invalid ZIP member")
            data = read_exact(row, archive.read(member))
            with Image.open(io.BytesIO(data)) as image:
                if (image.format != "WEBP" or getattr(image, "n_frames", 1) != 1
                        or min(image.size) < 300 or max(image.size) > 1600):
                    raise ValueError("Expected static 300–1600px WebP: " + row["path"])
                image.load()
            prepared[row["sha256"]] = data
    # No extraction of archive member paths; write only validated digest filenames.
    output.mkdir(parents=True, exist_ok=False)
    for digest, data in prepared.items():
        (output / (digest + ".webp")).write_bytes(data)
    (output / "manifest.json").write_text(json.dumps(rows, indent=2), encoding="utf-8")

def event_details(event):
    owner = event["repository"]["owner"]
    issue, comment = event["issue"], event["comment"]
    if (event["repository"]["full_name"] != "kinn-j/hatri"
            or event.get("action") != "created" or "pull_request" in issue
            or comment["user"]["id"] != owner["id"]
            or issue["user"]["id"] != owner["id"]
            or not issue["title"].startswith("Hatri photo intake: ")):
        raise ValueError("Only owner-created intake issues and owner comments are allowed")
    commit = re.findall(r"(?m)^HATRI-PHOTO-COMMIT: ([0-9a-f]{40})$", issue.get("body") or "")
    urls = ATTACH.findall(comment.get("body") or "")
    if len(commit) != 1 or len(urls) != 1:
        raise ValueError("Expected one pinned candidate commit and one GitHub ZIP attachment")
    return commit[0], urls[0]

def approved_host(url):
    u = urlsplit(url)
    host = u.hostname or ""
    return (u.scheme == "https" and not u.username and not u.password and u.port in (None, 443)
            and (host == "github.com" or host.endswith(".githubusercontent.com")
                 or re.fullmatch(r"github-production-(?:user-asset|repository-file)-[a-z0-9-]+\.s3\.amazonaws\.com", host)))

class AttachmentRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not approved_host(newurl):
            raise ValueError("Attachment redirect not allowed")
        return super().redirect_request(req, fp, code, msg, headers, newurl)

def download_attachment(url, path):
    if not ATTACH.fullmatch(url):
        raise ValueError("Only GitHub issue ZIP attachments are supported")
    opener = urllib.request.build_opener(AttachmentRedirect())
    try:
        with opener.open(urllib.request.Request(url, headers={"User-Agent": "Hatri-photo-intake"}), timeout=45) as response:
            if not approved_host(response.geturl()):
                raise ValueError("Unapproved attachment origin")
            data = response.read(MAX_ZIP + 1)
    except Exception as exc:
        raise RuntimeError("Could not download GitHub attachment; check public availability") from None
    if len(data) > MAX_ZIP:
        raise ValueError("Attachment too large")
    path.write_bytes(data)

def prepare(event_path, work):
    commit, url = event_details(json.loads(event_path.read_text(encoding="utf-8")))
    # Checkout is trusted main. Fetch candidate as a Git object only, never checkout or execute it.
    subprocess.run(["git", "fetch", "--no-tags", "--depth=1", "origin", commit], check=True)
    raw = subprocess.check_output(["git", "show", commit + ":cloudflare/catalogue-archive.json"])
    if len(raw) > 8 * 1024 * 1024:
        raise ValueError("Candidate archive exceeds limit")
    before = json.loads(Path("cloudflare/catalogue-archive.json").read_text(encoding="utf-8"))
    rows = additions(before, json.loads(raw))
    work.mkdir(parents=True, exist_ok=True)
    package = work / "photos.zip"
    download_attachment(url, package)
    validate_zip(package, rows, work / "validated")
    print("Validated", len(rows), "individual photos for commit", commit)

def immutable_put(client, key, data, content_type):
    from botocore.exceptions import ClientError
    try:
        client.put_object(Bucket=BUCKET, Key=key, Body=data,
                          ContentType=content_type, IfNoneMatch="*")
    except ClientError as exc:
        if exc.response.get("ResponseMetadata", {}).get("HTTPStatusCode") != 412:
            raise
    obj = client.get_object(Bucket=BUCKET, Key=key)
    try:
        actual = obj["Body"].read(len(data) + 1)
    finally:
        obj["Body"].close()
    if actual != data:
        raise ValueError("Immutable R2 read-back mismatch: " + key)

def receipt_key(row):
    return "catalogue/review-v1/" + row["sha256"] + "/" + row["path"].removeprefix("images/") + ".json"

def upload(directory):
    import boto3
    endpoint = os.environ.get("HATRI_R2_ENDPOINT", "").rstrip("/")
    if not re.fullmatch(r"https://[a-f0-9]{32}\.r2\.cloudflarestorage\.com", endpoint):
        raise ValueError("Missing or invalid R2 account endpoint")
    if not all(os.environ.get(k) for k in ("AWS_ACCESS_KEY_ID", "AWS_SECRET_ACCESS_KEY")):
        raise ValueError("Missing existing R2 secrets")
    client = boto3.client("s3", endpoint_url=endpoint, region_name="auto")
    rows = json.loads((directory / "manifest.json").read_text(encoding="utf-8"))
    # Revalidate the trusted prepare step's data before any writes.
    rows = additions({"format":1,"images":[]}, {"format":1,"images":rows})
    for row in rows:
        data = read_exact(row, (directory / (row["sha256"] + ".webp")).read_bytes())
        immutable_put(client, row["key"], data, "image/webp")
        receipt = json.dumps(row, sort_keys=True, separators=(",", ":")).encode()
        immutable_put(client, receipt_key(row), receipt, "application/json")
        print("Verified R2:", row["path"])
    print("R2 read-back verified:", len(rows))

def verify(directory):
    rows = json.loads((directory / "manifest.json").read_text(encoding="utf-8"))
    for row in rows:
        url = REVIEW + "/" + row["path"] + "?rev=" + row["sha256"] + "-v1&catalogue-audit=intake"
        req = urllib.request.Request(url, headers={"Cache-Control":"no-cache"})
        with urllib.request.urlopen(req, timeout=30) as response:
            if response.geturl() != url or response.headers.get("X-Hatri-Image-Source") != "r2":
                raise ValueError("Review worker not verified: " + row["path"])
            read_exact(row, response.read(row["bytes"] + 1))
    print("SUCCESS:", len(rows), "photos verified from review Worker")

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mode", choices=["prepare", "upload", "verify"])
    parser.add_argument("directory", type=Path)
    parser.add_argument("--event", type=Path)
    args = parser.parse_args()
    if args.mode == "prepare":
        if not args.event:
            parser.error("prepare requires --event")
        prepare(args.event, args.directory)
    else:
        {"upload":upload, "verify":verify}[args.mode](args.directory)
