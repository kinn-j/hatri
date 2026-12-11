#!/usr/bin/env python3
"""Prepare one reviewable cleanup commit; verify R2 bytes before removing any file."""
import argparse, concurrent.futures, hashlib, json, os, subprocess, tempfile, urllib.request
from pathlib import Path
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
                    '--max-time','90','--header','Cache-Control: no-cache',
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
    for r in m['images']:
        p=Path(r['path'])
        assert not p.is_absolute() and '..' not in p.parts and p.parts[0]=='images'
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
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        for i,_ in enumerate(pool.map(download,rows),1):
            if i%100==0: print('Verified',i,flush=True)
    MANIFEST.write_text(json.dumps({'format':1,'source_commit':original['commit'],'images':rows},indent=2)+'\n',encoding='utf-8')
    subprocess.run(['git','add',str(MANIFEST)],check=True)
    # All remote bytes have been independently verified before the first removal.
    for i in range(0,len(rows),100):
        subprocess.run(['git','rm','--',*[r['path'] for r in rows[i:i+100]]],check=True)
    print('Prepared manifest and',len(rows),'tracked photo removals. Review git diff --cached before committing.')
def fixtures():
    if not MANIFEST.exists(): return
    m=load()
    # Local test fixtures only. Production never packages these bytes.
    # Fetch verified immutable bytes from R2, not the repository history.
    def restore(r):
        target=ROOT/r['path']
        if target.exists():
            check(r,target.read_bytes())
            return
        data=download(r)
        target.parent.mkdir(parents=True,exist_ok=True)
        target.write_bytes(data)
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        for _ in pool.map(restore,m['images']): pass
    print('Restored',len(m['images']),'verified local test fixtures')
def worker():
    if not MANIFEST.exists(): raise RuntimeError('Cleanup manifest missing')
    m=load()
    (ROOT/'cloudflare/catalogue-image-manifest.json').write_text(json.dumps({r['path']:r for r in m['images']},separators=(',',':')),encoding='utf-8')
if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('mode',choices=['prepare','fixtures','worker'])
    args=parser.parse_args()
    {'prepare':prepare,'fixtures':fixtures,'worker':worker}[args.mode]()
