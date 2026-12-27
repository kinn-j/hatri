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
# Primary key suffix lengths, in schema order. Seek past the previous key
# instead of scanning every preceding row again for each page.
KEYS = dict(zip(TABLES, (0, 1, 1, 2, 3, 4)))
PACKED = ("catalog_v_recipe_tags", "catalog_v_links")

def pages(query, table, columns, keys, snap, size=100):
    cursor = []
    while True:
        sql = "SELECT "+",".join(columns)+" FROM "+table+" WHERE snapshot=?"
        if cursor:
            sql += " AND ("+",".join(keys)+") > ("+",".join(["?"]*len(keys))+")"
        if keys:
            sql += " ORDER BY "+",".join(keys)
        batch = query(sql+" LIMIT ?", [snap, *cursor, size])
        if not isinstance(batch, list) or len(batch)>size:
            raise ValueError("invalid query result")
        yield from batch
        if len(batch)<size or not keys:
            return
        cursor = [batch[-1][key] for key in keys]

def verify(report, query, packed=False):
    snap=report["snapshot"]
    if not re.fullmatch("[a-f0-9]{64}",snap) or set(report["counts"])!=set(TABLES) or set(report["rowHashes"])!=set(TABLES):
        raise ValueError("invalid report")
    for count in report["counts"].values():
        if type(count) is not int or not 0<=count<=1000000:
            raise ValueError("invalid row count")
    derived={}
    if packed:
        derived={name:[] for name in PACKED}
        for part,item in enumerate(pages(query,"hatri_rehearsal_links",("part","payload"),("part",),snap,20)):
            chunk=json.loads(item["payload"])
            name=chunk["table"]
            if item["part"]!=part or name not in derived or not isinstance(chunk["rows"],list) or not chunk["rows"]:
                raise ValueError("invalid rehearsal chunk")
            derived[name].extend(chunk["rows"])
            if len(derived[name])>report["counts"][name]:
                raise ValueError("unexpected additional rows: "+name)
    results={}
    for table,columns in TABLES.items():
        count=report["counts"][table]
        rows=derived.get(table,[])
        if table not in derived:
            for row in pages(query, table, columns, columns[1:1+KEYS[table]], snap):
                rows.append([row[col] for col in columns])
                if len(rows)>count:
                    raise ValueError("unexpected additional rows: "+table)
        digest=hashlib.sha256(canonical(sorted(rows,key=canonical)).encode("utf-8")).hexdigest()
        if len(rows)!=count or digest!=report["rowHashes"][table]:
            raise ValueError("row verification failed: "+table)
        results[table]=len(rows)
    return {"snapshot":snap,"counts":results,"exactRowHashesVerified":True,"activationReady":False}
def rehearsal_state(query, snap):
    def checked(sql, params):
        rows=query(sql, params)
        if not isinstance(rows,list):
            raise ValueError("invalid D1 response")
        return rows
    tables={r["name"] for r in checked(
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('catalog_v_snapshots','hatri_rehearsal_links')", [])}
    if "catalog_v_snapshots" in tables and checked("SELECT snapshot FROM catalog_v_snapshots WHERE snapshot=?", [snap]):
        if "hatri_rehearsal_links" in tables and checked("SELECT part FROM hatri_rehearsal_links WHERE snapshot=? LIMIT 1", [snap]):
            return "packed"
        return "normalized"
    if "hatri_rehearsal_links" in tables and checked(
            "SELECT 1 AS busy FROM hatri_rehearsal_links WHERE part=0 AND imported=date('now') LIMIT 1", []):
        raise ValueError("One new rehearsal snapshot per UTC day. Retry after 00:00 UTC.")
    return "absent"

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
    p.add_argument("--ios-rehearsal",action="store_true")
    p.add_argument("--plan",action="store_true",help="only request import for a confirmed absent rehearsal snapshot")
    args=p.parse_args()
    if args.plan and not args.ios_rehearsal:
        p.error("--plan requires --ios-rehearsal")
    report=json.loads(args.report.read_text(encoding="utf-8"))
    def run(query):
        state=rehearsal_state(query,report["snapshot"]) if args.ios_rehearsal else "normalized"
        if args.plan:
            print(state)
            return None
        if state=="absent":
            raise ValueError("missing rehearsal snapshot")
        return verify(report,query,packed=state=="packed")
    if args.sqlite:
        with sqlite3.connect(args.sqlite.resolve().as_uri()+"?mode=ro",uri=True) as db:
            db.row_factory=sqlite3.Row
            result=run(lambda sql,params:[dict(r) for r in db.execute(sql,params)])
    else:
        result=run(remote_query())
    if result is None:
        return
    result["mode"]="sqlite" if args.sqlite else "remote"
    print(canonical(result))
if __name__=="__main__":
    main()
