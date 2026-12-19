#!/usr/bin/env python3
"""Upload and verify original WebP photos for a new Hatri catalogue batch."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import os
import re
import subprocess
import tempfile
from pathlib import Path

BUCKET = "hatri-catalogue"
EXTENSIONS = {".webp", ".png", ".jpg", ".jpeg", ".avif", ".ico"}
NEW_PATH = re.compile(r"images/(?:ingredients/)?[a-z0-9]+(?:-[a-z0-9]+)*\.webp")
ARCHIVE_PATH = re.compile(r"images/(?:ingredients/)?[a-zA-Z0-9_.-]+")
SHA = re.compile(r"[0-9a-f]{64}")


def digest(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def object_key(path, sha):
    return f"catalogue/sha256/{sha}{Path(path).suffix.lower()}"


def validate_row(row):
    path = row.get("path")
    sha = row.get("sha256")
    size = row.get("bytes")
    if (not isinstance(path, str) or not ARCHIVE_PATH.fullmatch(path)
            or Path(path).suffix.lower() not in EXTENSIONS
            or not isinstance(sha, str) or not SHA.fullmatch(sha)
            or type(size) is not int or size <= 0
            or row.get("key") != object_key(path, sha)):
        raise ValueError(f"Invalid catalogue archive row: {path}")


def s3(endpoint, *args):
    if not re.fullmatch(r"https://[a-f0-9]{32}(?:\.[a-z0-9-]+)?\.r2\.cloudflarestorage\.com/?", endpoint):
        raise ValueError("Set HATRI_R2_ENDPOINT to the account's HTTPS R2 S3 endpoint.")
    return subprocess.run(
        ["aws", "--endpoint-url", endpoint.rstrip("/"), "--region", "auto",
         "--no-cli-pager", "s3api", *args],
        capture_output=True, text=True, timeout=180,
    )


def verify_download(path, row):
    if path.stat().st_size != row["bytes"] or digest(path) != row["sha256"]:
        raise ValueError(f"R2 read-back checksum or size mismatch: {row['path']}")


def boto_client(endpoint):
    if not re.fullmatch(r'https://[a-f0-9]{32}(?:\.[a-z0-9-]+)?\.r2\.cloudflarestorage\.com/?', endpoint):
        raise ValueError('Invalid R2 endpoint')
    import boto3
    return boto3.client('s3', endpoint_url=endpoint.rstrip('/'), region_name='auto')


def read_original(endpoint, row, target):
    validate_row(row)
    if os.getenv('HATRI_R2_USE_BOTO3')=='1':
        with target.open('wb') as f:
            obj=boto_client(endpoint).get_object(Bucket=BUCKET, Key=row['key'])
            try:
                for chunk in obj['Body'].iter_chunks(chunk_size=65536): f.write(chunk)
            finally: obj['Body'].close()
        verify_download(target,row)
        return
    result = s3(endpoint, "get-object", "--bucket", BUCKET, "--key", row["key"], str(target))
    if result.returncode:
        raise OSError(f"R2 read failed for {row['path']}: {result.stderr.strip()}")
    verify_download(target, row)


def upload_original(endpoint, row, source, target):
    if os.getenv('HATRI_R2_USE_BOTO3')=='1':
        from botocore.exceptions import ClientError
        try:
            with source.open('rb') as stream:
                boto_client(endpoint).put_object(Bucket=BUCKET,Key=row['key'],Body=stream,ContentType='image/webp',IfNoneMatch='*')
        except ClientError as exc:
            if exc.response.get('Error',{}).get('Code') not in ('PreconditionFailed','412'): raise
        read_original(endpoint,row,target)
        return
    result = s3(
        endpoint, "put-object", "--bucket", BUCKET, "--key", row["key"],
        "--body", str(source), "--content-type", "image/webp", "--if-none-match", "*",
    )
    if result.returncode and "(PreconditionFailed)" not in result.stderr:
        raise OSError(f"R2 upload failed for {row['path']}: {result.stderr.strip()}")
    read_original(endpoint, row, target)


def check_webp(source, path):
    from PIL import Image

    with Image.open(source) as image:
        if image.format != "WEBP":
            raise ValueError(f"Expected a WebP photo: {path}")
        if not path.startswith("images/ingredients/") and min(image.size) < 300:
            raise ValueError(f"Dish photo must be at least 300 pixels on its shorter edge: {path}")
        image.load()


def add_photos(archive_path, source_dir, paths, endpoint, *, workers=1):
    if not 1 <= workers <= 8:
        raise ValueError("Use 1–8 concurrent photo transfers.")
    source_dir = source_dir.resolve(strict=True)
    original = archive_path.read_bytes()
    archive = json.loads(original)
    if archive["format"] != 1:
        raise ValueError("Unsupported catalogue archive format.")
    existing = {row["path"]: row for row in archive["images"]}
    if not paths or len(set(paths)) != len(paths):
        raise ValueError("Provide one or more distinct catalogue photo paths.")

    with tempfile.TemporaryDirectory() as directory:
        work = Path(directory)
        batch = []
        for index, path in enumerate(sorted(paths)):
            if not NEW_PATH.fullmatch(path):
                raise ValueError(f"Invalid new WebP catalogue path: {path}")
            source = (source_dir / path).resolve(strict=True)
            if not source.is_relative_to(source_dir) or not source.is_file():
                raise ValueError(f"Photo must be a file inside the staging directory: {path}")
            # Freeze the bytes before decoding so a later edit cannot change the upload.
            frozen = work / f"{index}.webp"
            frozen.write_bytes(source.read_bytes())
            check_webp(frozen, path)
            sha = digest(frozen)
            row = {"path": path, "bytes": frozen.stat().st_size,
                   "sha256": sha, "key": object_key(path, sha)}
            if path in existing and existing[path] != row:
                raise ValueError(f"Catalogue path already points to different bytes: {path}")
            batch.append((row, frozen))

        pending = [row for row, _ in batch if row["path"] not in existing]
        def transfer(pair):
            row, source = pair
            target = work / (source.stem + "-download")
            if row["path"] in existing:
                read_original(endpoint, row, target)
            else:
                upload_original(endpoint, row, source, target)
            target.unlink()
            return row
        # Independent content-addressed originals can transfer concurrently.
        # Every task finishes before the archive changes; failure retains the
        # old manifest and a retry can safely reuse already uploaded objects.
        with ThreadPoolExecutor(max_workers=workers) as pool:
            for row in pool.map(transfer, batch):
                print(f"Verified {row['path']} ({row['sha256']})", flush=True)

    if pending:
        archive["images"].extend(pending)
        # Place the temporary file alongside the archive for an atomic replacement.
        with tempfile.NamedTemporaryFile(dir=archive_path.parent, delete=False) as draft:
            candidate = Path(draft.name)
        try:
            candidate.write_bytes((json.dumps(archive, indent=2, ensure_ascii=False) + "\n").encode("utf-8"))
            if archive_path.read_bytes() != original:
                raise ValueError("Catalogue archive changed during upload. Re-run against the updated archive.")
            candidate.replace(archive_path)
        finally:
            candidate.unlink(missing_ok=True)
    return len(pending)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source-dir", required=True, type=Path)
    parser.add_argument("paths", nargs="+", help="Explicit images/... WebP paths relative to --source-dir")
    args = parser.parse_args()
    endpoint = os.environ.get("HATRI_R2_ENDPOINT")
    if not endpoint:
        parser.error("Set HATRI_R2_ENDPOINT and configure a bucket-scoped AWS CLI profile.")
    archive = Path(__file__).resolve().parents[1] / "cloudflare/catalogue-archive.json"
    try:
        added = add_photos(archive, args.source_dir, args.paths, endpoint)
    except (OSError, ValueError, subprocess.TimeoutExpired) as error:
        parser.exit(1, f"{error}\n")
    print(f"Added {added} verified catalogue archive entries.")


if __name__ == "__main__":
    main()
