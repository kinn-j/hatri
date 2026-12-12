#!/usr/bin/env python3
"""Build bounded browse thumbnails from verified originals. Never modify originals."""
import argparse, concurrent.futures, hashlib, io, json, os
from pathlib import Path
from PIL import Image, ImageOps
ROOT=Path(__file__).resolve().parents[1]
ROWS=json.loads((ROOT/'cloudflare/catalogue-archive.json').read_text())['images']
BUCKET='hatri-catalogue'
def thumbnail(data, size=320, budget=32768):
    with Image.open(io.BytesIO(data)) as source:
        image=ImageOps.exif_transpose(source).convert('RGB')
        image.thumbnail((size,size),Image.Resampling.LANCZOS)
        for quality in (76,66,56,46,36):
            out=io.BytesIO()
            image.save(out,'WEBP',quality=quality,method=4)
            if out.tell()<=budget: return out.getvalue()
        image.thumbnail((int(size*0.7),int(size*0.7)),Image.Resampling.LANCZOS)
        out=io.BytesIO()
        image.save(out,'WEBP',quality=45,method=4)
        if out.tell()>budget: raise RuntimeError('Image variant exceeds budget')
        return out.getvalue()
def reusable_variants(previous, rows):
    """Accept metadata only from a previously audited manifest for identical originals."""
    def valid(variant, budget):
        if not isinstance(variant,dict): return False
        sha=variant.get('sha256')
        return isinstance(sha,str) and len(sha)==64 and all(c in '0123456789abcdef' for c in sha) and type(variant.get('bytes')) is int and 0<variant['bytes']<=budget and variant.get('key')=='catalogue/thumb-v1/'+sha+'.webp'
    result={}
    for row in rows:
        prior=previous.get(row['path'])
        if not isinstance(prior,dict) or any(prior.get(k)!=row[k] for k in ('sha256','bytes','key')): continue
        thumb,detail=prior.get('thumbnail'),prior.get('detail')
        if valid(thumb,32768) and valid(detail,184320):
            result[row['sha256']]={**thumb,'detail':detail}
    return result

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--upload',action='store_true')
    parser.add_argument('--output',type=Path,required=True)
    parser.add_argument('--previous-manifest',type=Path)
    args=parser.parse_args()
    client=None
    if args.upload:
        import boto3
        endpoint=os.environ['HATRI_R2_ENDPOINT'].rstrip('/')
        if not endpoint.startswith('https://') or not endpoint.endswith('.r2.cloudflarestorage.com'): raise RuntimeError('Invalid R2 endpoint')
        client=boto3.client('s3',endpoint_url=endpoint,region_name='auto')
    unique={r['sha256']:r for r in ROWS if not Path(r['path']).name.startswith('meal-previews')}
    reused=reusable_variants(json.loads(args.previous_manifest.read_text()),ROWS) if args.upload and args.previous_manifest else {}
    def build(row):
        if row['sha256'] in reused: return row['sha256'],reused[row['sha256']]
        if client:
            data=client.get_object(Bucket=BUCKET,Key=row['key'])['Body'].read()
        else:
            data=(ROOT/row['path']).read_bytes()
        if len(data)!=row['bytes'] or hashlib.sha256(data).hexdigest()!=row['sha256']: raise RuntimeError('Original checksum mismatch: '+row['path'])
        def store(variant):
            sha=hashlib.sha256(variant).hexdigest()
            key='catalogue/thumb-v1/'+sha+'.webp'
            if client:
                # Content addressed; never overwrite originals or existing variants.
                try:
                    client.head_object(Bucket=BUCKET,Key=key)
                except client.exceptions.ClientError as error:
                    if error.response['ResponseMetadata']['HTTPStatusCode']!=404: raise
                    try:
                        client.put_object(Bucket=BUCKET,Key=key,Body=variant,ContentType='image/webp',IfNoneMatch='*')
                    except client.exceptions.ClientError as conflict:
                        if conflict.response['ResponseMetadata']['HTTPStatusCode']!=412: raise
                verified=client.get_object(Bucket=BUCKET,Key=key)['Body'].read()
                if verified!=variant: raise RuntimeError('Image variant readback mismatch')
            return dict(sha256=sha,bytes=len(variant),key=key)
        thumb=store(thumbnail(data))
        # Preserve the original and pre-generate a bounded, full recipe view.
        thumb['detail']=store(thumbnail(data,960,184320))
        return row['sha256'],thumb
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        thumbs=dict(pool.map(build,unique.values()))
    result={r['path']:thumbs[r['sha256']] for r in ROWS if r['sha256'] in thumbs}
    args.output.write_text(json.dumps(result,separators=(',',':')))
    print('Prepared thumbnail paths:',len(result),'reused unique variants:',len(reused),'total unique browse bytes:',sum(r['bytes'] for r in thumbs.values()))
if __name__=='__main__': main()
