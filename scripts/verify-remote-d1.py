"""Read-only remote D1 verification via official Cloudflare API.
Requires account/database IDs and a token with D1 read permission in environment.
Does not import, deploy, activate or modify remote data.
"""
import argparse
import hashlib
import json
import os
import re
import sqlite3
import sys
import urllib.request
from pathlib import Path

TABLES = {
 "catalog_v_snapshots": ("snapshot","manifest"),
 "catalog_v_recipes": ("snapshot","id","name","name_hi","diet","payload"),
 "catalog_v_ingredients": ("snapshot","id","payload"),
 "catalog_v_tags": ("snapshot","kind","id"),
 "catalog_v_recipe_tags": ("snapshot","recipe_id","kind","tag_id"),
 "catalog_v_links": ("snapshot","recipe_id","kind","position","ordinal","ingredient_id","component_id","optional","line"),
}
def canonical(x):
    return json.dumps(x, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False)
def verify(report, query):
    snap=report["snapshot"]
    if not re.fullmatch("[a-f0-9]{64}",snap) or set(report["counts"])!=set(TABLES) or set(report["rowHashes"])!=set(TABLES):
        raise ValueError("invalid report")
    results={}
    for table,columns in TABLES.items():
        count=report["counts"][table]
        if type(count) is not int or not 0<=count<=1000000:
            raise ValueError("invalid row count")
        # Deterministic ordering by the primary key prefix; bounded results.
        # The fixed columns/table names come only from this source file.
        rows=[]
        size=100
        for offset in range(0,count+1,size):
            batch=query("SELECT "+",".join(columns)+" FROM "+table+" WHERE snapshot=? ORDER BY "+",".join(columns)+" LIMIT ? OFFSET ?",[snap,size,offset])
            if not isinstance(batch,list) or len(batch)>size:
                raise ValueError("invalid query result")
            rows.extend([[row[col] for col in columns] for row in batch])
            if len(rows)>count:
                raise ValueError("unexpected additional rows: "+table)
            if len(batch)<size:break
        digest=hashlib.sha256(canonical(sorted(rows,key=canonical)).encode("utf-8")).hexdigest()
        if len(rows)!=count or digest!=report["rowHashes"][table]:
            raise ValueError("row verification failed: "+table)
        results[table]=len(rows)
    return {"snapshot":snap,"counts":results,"exactRowHashesVerified":True,"activationReady":False}
def remote_query():
    account=os.environ["CLOUDFLARE_ACCOUNT_ID"]
    database=os.environ["CLOUDFLARE_DATABASE_ID"]
    token=os.environ["CLOUDFLARE_API_TOKEN"]
    if not re.fullmatch("[a-fA-F0-9]{32}",account) or not re.fullmatch("[a-fA-F0-9-]{36}",database):
        raise ValueError("invalid account or database ID")
    url="https://api.cloudflare.com/client/v4/accounts/"+account+"/d1/database/"+database+"/query"
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self,*args,**kwargs):return None
    opener=urllib.request.build_opener(NoRedirect())
    def query(sql,params):
        request=urllib.request.Request(url,data=json.dumps({"sql":sql,"params":params}).encode(),headers={"Authorization":"Bearer "+token,"Content-Type":"application/json"},method="POST")
        try:
            with opener.open(request,timeout=30) as response:
                body=json.load(response)
            if body.get("success") is not True or len(body["result"])!=1 or body["result"][0].get("success") is not True:
                raise ValueError("D1 query failed")
            return body["result"][0]["results"]
        except Exception:
            raise RuntimeError("D1 read failed; check permissions, IDs and connectivity") from None
    return query
def main():
    p=argparse.ArgumentParser()
    p.add_argument("report",type=Path)
    p.add_argument("--sqlite",type=Path,help="rehearsal only: verify a local SQLite file")
    args=p.parse_args()
    report=json.loads(args.report.read_text(encoding="utf-8"))
    if args.sqlite:
        with sqlite3.connect(args.sqlite.resolve().as_uri()+"?mode=ro",uri=True) as db:
            db.row_factory=sqlite3.Row
            result=verify(report,lambda sql,params:[dict(r) for r in db.execute(sql,params)])
        result["mode"]="sqlite"
    else:
        result=verify(report,remote_query())
        result["mode"]="remote"
    print(canonical(result))
if __name__=="__main__":
    main()
