#!/usr/bin/env python3
"""Copy tracked catalogue image bytes to a dedicated R2 bucket, then read back.
Requires AWS CLI v2 and bucket-scoped R2 S3 credentials for --copy/--verify.
No deletion, no application changes. Keys are content-addressed by SHA-256.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess
import tempfile

EXTENSIONS = {'.webp', '.jpg', '.jpeg', '.png', '.gif', '.avif', '.svg', '.bmp', '.ico', '.tif', '.tiff', '.heic', '.heif'}

def git(*args):
    return subprocess.check_output(['git', *args])

def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()

def inventory(root):
    files = git('ls-tree', '-r', '-z', 'HEAD').split(b'\0')
    rows = []
    for entry in files:
        if not entry:
            continue
        meta, raw = entry.split(b'\t', 1)
        path = os.fsdecode(raw)
        if Path(path).suffix.lower() not in EXTENSIONS:
            continue
        mode, kind, blob = meta.decode().split()
        if mode not in ('100644', '100755') or kind != 'blob':
            raise RuntimeError('Unexpected image entry: ' + path)
        local = root / path
        if not local.is_file() or local.is_symlink():
            raise RuntimeError('Missing or unsafe source: ' + path)
        if git('hash-object', '--', path).decode().strip() != blob:
            raise RuntimeError('Source differs from committed bytes: ' + path)
        sha = digest(local)
        rows.append(dict(path=path, bytes=local.stat().st_size, sha256=sha,
                         key='catalogue/sha256/' + sha + Path(path).suffix.lower()))
    if not rows:
        raise RuntimeError('No images found')
    return rows

def aws(endpoint, *args):
    subprocess.run(['aws', '--endpoint-url', endpoint, '--no-cli-pager', *args], check=True)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode', choices=['inventory', 'copy', 'verify'])
    parser.add_argument('--manifest', required=True, type=Path)
    parser.add_argument('--bucket', default='hatri-catalogue')
    parser.add_argument('--endpoint', default=os.environ.get('HATRI_R2_ENDPOINT'))
    parser.add_argument('--max-bytes', type=int, default=8_000_000_000)
    args = parser.parse_args()
    if args.bucket != 'hatri-catalogue':
        parser.error('Use the dedicated hatri-catalogue bucket only')
    args.manifest = args.manifest.resolve()
    root = Path(os.fsdecode(git('rev-parse', '--show-toplevel').strip()))
    os.chdir(root)
    rows = inventory(root)
    unique = {r['key']: r for r in rows}
    total = sum(r['bytes'] for r in rows)
    unique_total = sum(r['bytes'] for r in unique.values())
    manifest = dict(commit=git('rev-parse', 'HEAD').decode().strip(), files=len(rows),
                    total_bytes=total, objects=len(unique), object_bytes=unique_total, images=rows)
    print(json.dumps({k:v for k,v in manifest.items() if k != 'images'}, indent=2), flush=True)
    if args.mode == 'inventory':
        with args.manifest.open('x', encoding='utf-8') as stream:
            json.dump(manifest, stream, indent=2)
        return
    if json.loads(args.manifest.read_text(encoding='utf-8')) != manifest:
        raise RuntimeError('Manifest does not match current committed inventory')
    if unique_total > args.max_bytes:
        raise RuntimeError('Storage safety ceiling exceeded; review account usage')
    if not args.endpoint or not args.endpoint.startswith('https://') or not args.endpoint.rstrip('/').endswith('.r2.cloudflarestorage.com'):
        parser.error('A valid Cloudflare R2 S3 endpoint is required')
    endpoint = args.endpoint.rstrip('/')
    with tempfile.TemporaryDirectory() as tmp:
        target = Path(tmp) / 'object'
        for i, row in enumerate(unique.values(), 1):
            uri = 's3://' + args.bucket + '/' + row['key']
            source = root / row['path']
            if args.mode == 'copy':
                if digest(source) != row['sha256']:
                    raise RuntimeError('Source changed: ' + row['path'])
                # Conditional create; never overwrite an existing object.
                result = subprocess.run(['aws', '--endpoint-url', endpoint, '--no-cli-pager',
                    's3api', 'put-object', '--bucket', args.bucket, '--key', row['key'],
                    '--body', str(source), '--if-none-match', '*'], capture_output=True, text=True)
                if result.returncode and 'PreconditionFailed' not in result.stderr:
                    raise RuntimeError('Upload failed: ' + row['path'] + ': ' + result.stderr)
            aws(endpoint, 's3api', 'get-object', '--bucket', args.bucket, '--key', row['key'], str(target))
            if target.stat().st_size != row['bytes'] or digest(target) != row['sha256']:
                raise RuntimeError('Read-back mismatch: ' + row['path'])
            target.unlink()
            print(f'Verified {i}/{len(unique)}: {row["path"]}', flush=True)
    print('All committed image objects verified. No local files deleted.')

if __name__ == '__main__':
    main()
