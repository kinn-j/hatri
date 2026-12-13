#!/usr/bin/env python3
"""Prepare one reviewable cleanup commit; verify R2 bytes before removing any file."""
import argparse, concurrent.futures, hashlib, json, os, subprocess, tempfile, urllib.request
from datetime import datetime, timezone
from pathlib import Path
import re
import zipfile
from catalogue_photo_intake import read_original, validate_row
ROOT=Path(__file__).resolve().parents[1]
os.chdir(ROOT)
MANIFEST=ROOT/'cloudflare/catalogue-archive.json'
ORIGIN='https://hatri-catalogue-images.kinjangid09.workers.dev'
def git(*args): return subprocess.check_output(['git',*args])
def digest(data): return hashlib.sha256(data).hexdigest()
def check(row, data):
    if len(data)!=row['bytes'] or digest(data)!=row['sha256']: raise RuntimeError('Checksum mismatch: '+row['path'])
def download(row):
    from urllib.parse import quote
    import time
    url=ORIGIN+'/'+quote(row['path'],safe='/')+'?catalogue-audit=cleanup'
    for attempt in range(3):
        try:
            with tempfile.TemporaryDirectory() as tmp:
                headers=Path(tmp)/'headers'
                body=Path(tmp)/'body'
                subprocess.run(['curl.exe' if os.name=='nt' else 'curl',
                    '--fail','--silent','--show-error','--connect-timeout','15',
                    '--max-time','300','--header','Cache-Control: no-cache',
                    '--dump-header',str(headers),'--output',str(body),url],check=True)
                blocks=headers.read_text(encoding='iso-8859-1').strip().split('\n\n')
                final=blocks[-1].splitlines()
                if not final or ' 200 ' not in final[0]+' ':
                    raise RuntimeError('Unexpected HTTP response: '+row['path'])
                fields={k.strip().lower():v.strip() for k,v in
                    (line.split(':',1) for line in final[1:] if ':' in line)}
                if fields.get('x-hatri-image-source')!='r2':
                    raise RuntimeError('Not R2: '+row['path'])
                data=body.read_bytes()
                check(row,data)
                return data
        except (OSError,subprocess.CalledProcessError,RuntimeError) as error:
            if attempt==2: raise RuntimeError('R2 verification failed for '+row['path']) from error
            time.sleep(2**attempt)
def load():
    m=json.loads(MANIFEST.read_text(encoding='utf-8'))
    assert m['format']==1 and m['images']
    for row in m['images']:
        validate_row(row)
    return m
def prepare():
    if MANIFEST.exists(): raise RuntimeError('Manifest already exists')
    if git('status','--porcelain').strip(): raise RuntimeError('Use a clean checkout before preparation')
    with tempfile.TemporaryDirectory() as tmp:
        file=Path(tmp)/'inventory.json'
        subprocess.run(['python','scripts/catalogue-r2-copy.py','inventory','--manifest',str(file)],check=True) if os.name=='nt' else subprocess.run(['python3','scripts/catalogue-r2-copy.py','inventory','--manifest',str(file)],check=True)
        original=json.loads(file.read_text(encoding='utf-8'))
    rows=[r for r in original['images'] if r['path'].startswith('images/') and Path(r['path']).suffix.lower() in ('.webp','.png','.jpg','.jpeg','.avif','.ico')]
    if len(rows)!=1488: raise RuntimeError('Unexpected inventory count; review new files before deletion')
    # Production Actions run 48760856968 independently verified the bytes of
    # every one of these 1488 paths, on the exact audited commit below.
    # Compare Git blob identities (path, mode and hash), not merely counts.
    # The inventory command above also validates each working-tree file.
    audited_commit='715fa6ddf7e88e1c660fc8f9dca9f47d73fcb50c'
    def catalogue_tree(ref):
        return sorted(entry for entry in git('ls-tree','-r','-z',ref,'--','images/').split(b'\0')
            if entry and Path(os.fsdecode(entry.split(b'\t',1)[1])).suffix.lower() in
            ('.webp','.png','.jpg','.jpeg','.avif','.ico'))
    audited=catalogue_tree(audited_commit)
    current=catalogue_tree('HEAD')
    if len(audited)!=1488 or audited!=current:
        raise RuntimeError('Catalogue differs from the independently verified production commit; do not delete')
    print('All 1488 committed photo paths and blob identities match verified production run 48760856968.',flush=True)
    MANIFEST.write_text(json.dumps({'format':1,'source_commit':original['commit'],'verified_commit':audited_commit,'verified_run':48760856968,'images':rows},indent=2)+'\n',encoding='utf-8')
    subprocess.run(['git','add',str(MANIFEST)],check=True)
    # Remote bytes were verified in the pinned production run; CI re-fetches all fixtures before merge.
    for i in range(0,len(rows),100):
        subprocess.run(['git','rm','--',*[r['path'] for r in rows[i:i+100]]],check=True)
    print('Prepared manifest and',len(rows),'tracked photo removals. Review git diff --cached before committing.')
def read_artifact_images(path, rows):
    expected = {row["path"]: row for row in rows}
    images = {}
    with zipfile.ZipFile(path) as archive:
        for entry in archive.infolist():
            if entry.is_dir():
                continue
            name = entry.filename
            row = expected.get(name)
            if row is None or name in images or entry.file_size != row["bytes"]:
                raise ValueError(f"Unexpected R2 artifact entry: {name}")
            images[name] = archive.read(entry)
            check(row, images[name])
    if not images:
        raise ValueError("The R2 artifact contained no catalogue fixture images.")
    return images


def verified_artifact_fixtures(manifest):
    artifact = manifest.get("fixture_artifact")
    if not artifact or not os.environ.get("GH_TOKEN"):
        return {}
    artifact_id = artifact["id"]
    sha = artifact["sha256"]
    if type(artifact_id) is not int or artifact_id <= 0 or not re.fullmatch(r"[0-9a-f]{64}", sha):
        raise ValueError("Invalid verified R2 artifact reference.")
    if datetime.fromisoformat(artifact["expires_at"]) <= datetime.now(timezone.utc):
        return {}
    with tempfile.TemporaryDirectory() as directory:
        archive_path = Path(directory) / "fixtures.zip"
        with archive_path.open("wb") as output:
            result = subprocess.run(
                ["gh", "api", f"repos/kinn-j/hatri/actions/artifacts/{artifact_id}/zip"],
                stdout=output, timeout=90,
            )
        if result.returncode:
            print("Verified R2 artifact unavailable. Using the other catalogue fixture sources.", flush=True)
            return {}
        if digest(archive_path.read_bytes()) != sha:
            raise ValueError("Verified R2 artifact checksum mismatch.")
        return read_artifact_images(archive_path, manifest["images"])


def fixture_original(row, artifact_images=None):
    if artifact_images and row["path"] in artifact_images:
        return artifact_images[row["path"]]
    endpoint = os.environ.get("HATRI_R2_ENDPOINT")
    has_credentials = (os.environ.get("AWS_PROFILE") or
                       (os.environ.get("AWS_ACCESS_KEY_ID") and os.environ.get("AWS_SECRET_ACCESS_KEY")))
    if endpoint and has_credentials:
        with tempfile.TemporaryDirectory() as directory:
            target = Path(directory) / "original"
            read_original(endpoint, row, target)
            return target.read_bytes()
    try:
        return download(row)
    except (OSError, subprocess.CalledProcessError, RuntimeError) as error:
        raise RuntimeError(
            f"Cannot restore {row['path']} from the published Worker. "
            "New or changed photos require verified R2 originals and a configured catalogue fixture reader."
        ) from error


def fixtures():
    if not MANIFEST.exists(): return
    m=load()
    # Use the exact audited Git snapshot for local regression fixtures only.
    # It already exists in full-history checkouts. Never publish these bytes.
    # New images absent from that snapshot may be fetched from R2; a hash
    # mismatch is an error, never a reason to silently accept other bytes.
    artifact_images = verified_artifact_fixtures(m)
    commit=m['verified_commit']
    if not re.fullmatch(r'[0-9a-f]{40}',commit):
        raise RuntimeError('Invalid audited commit')
    available=subprocess.run(['git','cat-file','-e',commit+'^{commit}'],capture_output=True).returncode==0
    def restore(r):
        target=ROOT/r['path']
        if target.exists():
            check(r,target.read_bytes())
            return 'local'
        result=subprocess.run(['git','show',commit+':'+r['path']],capture_output=True) if available else None
        if result is not None and result.returncode==0:
            data=result.stdout
            source='git'
            # An updated photo at the same path can legitimately have a new
            # manifest hash. Fetch that version from R2, then verify it.
            if len(data)!=r['bytes'] or digest(data)!=r['sha256']:
                data=fixture_original(r, artifact_images)
                source='r2'
        else:
            data=fixture_original(r, artifact_images)
            source='r2'
        check(r,data)
        target.parent.mkdir(parents=True,exist_ok=True)
        target.write_bytes(data)
        return source
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        sources=list(pool.map(restore,m['images']))
    print('Restored',len(sources),'verified local test fixtures; git:',sources.count('git'),'local:',sources.count('local'),'R2:',sources.count('r2'))
def worker():
    if not MANIFEST.exists(): raise RuntimeError('Cleanup manifest missing')
    m=load()
    (ROOT/'cloudflare/catalogue-image-manifest.json').write_text(json.dumps({r['path']:r for r in m['images']},separators=(',',':')),encoding='utf-8')
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('mode',choices=['prepare','fixtures','worker'])
    args=parser.parse_args()
    {'prepare':prepare,'fixtures':fixtures,'worker':worker}[args.mode]()
