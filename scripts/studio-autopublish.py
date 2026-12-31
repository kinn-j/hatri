#!/usr/bin/env python3
"""Permanent Studio release coordinator. Runs only on the trusted hosted workflow.

Never writes catalogue content itself. The shared publisher creates the branch;
this coordinator records progress, opens one ordinary PR and merges only after
the exact PR checks and a strict protected-main gate succeed.
"""
import argparse
import json
import os
import re
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request

REPO = "kinn-j/hatri"
SHA = re.compile(r"[0-9a-f]{40}")
HEX = re.compile(r"[0-9a-f]{64}")
WORKFLOWS = ("regression.yml", "native-preview.yml", "hatri-staging.yml")
CONTENT_FILES = {"src/catalogue/north-india-recipes.js", "src/i18n/north-india-hindi.js",
                 "images/photos.json", "cloudflare/catalogue-archive.json",
                 "docs/Hatri_Recipe_Catalog.xlsx", "sw.js"}
ACTIVE = ("preparing", "checking")


class PublicationError(Exception):
    pass


def require(condition, message):
    if not condition:
        raise PublicationError(message)


def now():
    return int(time.time() * 1000)


def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def remote_json(url, token, body=None, method=None):
    require(bool(token), "Publication credentials are not configured.")
    request = urllib.request.Request(url, method=method, data=None if body is None else json.dumps(body).encode(),
        headers={"Authorization": "Bearer "+token, "Accept": "application/json",
                 "Content-Type": "application/json", "User-Agent": "Hatri-Studio-Publication",
                 "X-GitHub-Api-Version": "2022-11-28"})
    # Tokens must never be forwarded to redirected hosts.
    with urllib.request.build_opener(NoRedirect).open(request, timeout=30) as response:
        return json.load(response)


class StudioDB:
    def __init__(self):
        account = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "")
        require(re.fullmatch(r"[0-9a-f]{32}", account), "Cloudflare account is not configured.")
        self.base = "https://api.cloudflare.com/client/v4/accounts/"+account
        self.token = os.environ.get("CLOUDFLARE_API_TOKEN", "")
        result = self.call("/d1/database?name=hatri-db")
        require(len(result)==1 and result[0].get("name")=="hatri-db"
                and re.fullmatch(r"[a-f0-9-]{36}", result[0].get("uuid","")), "Expected existing hatri-db.")
        self.db = result[0]["uuid"]

    def call(self, path, body=None):
        result = remote_json(self.base+path, self.token, body)
        require(result.get("success") is True, "Private publication status unavailable.")
        return result["result"]

    def query(self, sql, *params):
        rows = self.call("/d1/database/"+self.db+"/query", {"sql":sql,"params":list(params)})
        require(len(rows)==1 and rows[0].get("success") is True, "Private publication status update failed.")
        return rows[0]

    def rows(self, sql, *params):
        return self.query(sql,*params).get("results",[])

    def change(self, sql, *params):
        return self.query(sql,*params).get("meta",{}).get("changes",0)


def owner_run():
    run = os.environ.get("GITHUB_RUN_ID","")+":"+os.environ.get("GITHUB_RUN_ATTEMPT","")
    require(re.fullmatch(r"[0-9]+:[0-9]+",run), "Expected a hosted publication workflow.")
    return run


def claim(db, release):
    require(db.change("UPDATE hatri_admin_publications SET state='preparing',message=?,run_id=?,updated_at=? WHERE id=? AND state='queued' AND EXISTS(SELECT 1 FROM hatri_admin_release_packages WHERE id=?)",
              "Validating recipe changes and the original images.",owner_run(),now(),release,release)==1,
            "This publication is not queued or is already being processed.")


def owned(db, release, state, message, *, pr=None, merge=None):
    require(db.change("UPDATE hatri_admin_publications SET state=?,message=?,pr=COALESCE(?,pr),merge_sha=COALESCE(?,merge_sha),updated_at=? WHERE id=? AND run_id=? AND state IN ('preparing','checking')",
                      state,message,pr,merge,now(),release,owner_run())==1,
            "Publication ownership changed. Nothing was merged.")


def mark_failed(db, release, message="Publication stopped; your changes are saved. Open the publication details or save again to retry."):
    # Never replace a successful or different run's result.
    db.change("UPDATE hatri_admin_publications SET state='failed',message=?,updated_at=? WHERE id=? AND run_id=? AND state IN ('preparing','checking')",
              message,now(),release,owner_run())


def github(path, body=None, method=None):
    require(os.environ.get("GITHUB_REPOSITORY")==REPO, "Unexpected repository.")
    return remote_json("https://api.github.com/repos/"+REPO+path, os.environ.get("GH_TOKEN",""), body, method)


def main_head(api=github):
    sha = api("/git/ref/heads/main")["object"]["sha"]
    require(SHA.fullmatch(sha), "Invalid protected main reference.")
    return sha


def strict_checks(api=github):
    # Applicable branch rulesets or classic branch protection must require an
    # up-to-date base, closing the race after the explicit main-head check.
    try:
        rules = api("/rules/branches/main")
    except urllib.error.HTTPError as err:
        if err.code not in (403,404): raise
        rules = []
    if isinstance(rules,list) and any(r.get("type")=="required_status_checks"
            and r.get("parameters",{}).get("strict_required_status_checks_policy") is True
            and r.get("parameters",{}).get("required_status_checks") for r in rules):
        return True
    try:
        rules = api("/branches/main/protection/required_status_checks")
    except urllib.error.HTTPError as err:
        if err.code not in (403,404): raise
        return False
    return bool(rules.get("strict") is True and (rules.get("contexts") or rules.get("checks")))


def run_state(runs, head, branch, number, base):
    # Only runs for this exact commit and PR/base qualify. Require an actual
    # PR association; a successful push or manually dispatched run is not evidence.
    matches = [r for r in runs if r.get("event")=="pull_request" and r.get("head_sha")==head
               and r.get("head_branch")==branch and any(
                   p.get("number")==number and p.get("head",{}).get("sha")==head
                   and p.get("base",{}).get("sha")==base for p in r.get("pull_requests",[]))]
    if not matches: return "waiting"
    latest = max(matches,key=lambda r:(r.get("run_number",0),r.get("run_attempt",0)))
    if latest.get("status")!="completed": return "waiting"
    return "success" if latest.get("conclusion")=="success" else "failed"


def verified_pr(pr, number, branch, head, base):
    require(pr.get("number")==number and pr.get("state")=="open" and not pr.get("draft")
            and pr.get("head",{}).get("sha")==head and pr.get("head",{}).get("ref")==branch
            and pr.get("head",{}).get("repo",{}).get("full_name")==REPO
            and pr.get("base",{}).get("ref")=="main" and pr.get("base",{}).get("sha")==base,
            "The generated PR or main changed. Save again against the latest catalogue.")


def wait_checks(number, branch, head, base, api=github, *, seconds=3900, sleep=time.sleep):
    deadline = time.monotonic()+seconds
    while time.monotonic()<deadline:
        require(main_head(api)==base, "Main advanced during validation. Save again to publish against the latest catalogue.")
        verified_pr(api("/pulls/"+str(number)),number,branch,head,base)
        statuses=[]
        for workflow in WORKFLOWS:
            query = urllib.parse.urlencode({"head_sha":head,"event":"pull_request","per_page":20})
            result = api("/actions/workflows/"+workflow+"/runs?"+query)
            statuses.append(run_state(result["workflow_runs"],head,branch,number,base))
        require("failed" not in statuses, "A release check failed or was cancelled. Your changes are saved; inspect the PR and retry.")
        if all(s=="success" for s in statuses): return
        sleep(30)
    raise PublicationError("Release checks did not finish in time. Your changes are saved; retry later.")


def publish(db, release):
    branch="codex/studio-"+release[:24]
    require(git("branch","--show-current")==branch,"Expected the newly validated Studio content branch.")
    head,base=git("rev-parse","HEAD"),git("rev-parse","HEAD^")
    require(SHA.fullmatch(head) and SHA.fullmatch(base), "Invalid prepared commit.")
    require(git("rev-list","--count",base+".."+head)=="1", "Studio content must be a single reviewed commit.")
    paths=set(git("diff","--name-only",base,head).splitlines())
    require(bool(paths) and paths<=CONTENT_FILES and "src/catalogue/north-india-recipes.js" in paths
            and "sw.js" in paths, "Studio publication may change only the verified catalogue files.")
    require(main_head()==base, "Main advanced while preparing the release. Save again.")
    require(strict_checks(), "Main must have required, strict up-to-date checks enabled before automatic publication.")
    remote=github("/git/ref/heads/"+urllib.parse.quote(branch,safe="/"))["object"]["sha"]
    require(remote==head, "The prepared branch changed.")
    pr=github("/pulls", {"title":"Hatri Studio: publish "+release[:12],
                        "head":branch,"base":"main",
                        "body":"Automated owner-authorized catalogue publication. Normal regression, native preview and staging checks are mandatory.","draft":False})
    number=pr["number"]
    verified_pr(pr,number,branch,head,base)
    owned(db,release,"checking","Recipe validation passed; waiting for the existing release checks.",pr=number)
    wait_checks(number,branch,head,base)
    require(main_head()==base and strict_checks(), "Protected main changed during validation. Save again.")
    verified_pr(github("/pulls/"+str(number)),number,branch,head,base)
    # Normal merge endpoint, expected head, never admin override or force push.
    merged=github("/pulls/"+str(number)+"/merge",{"sha":head,"merge_method":"merge"},method="PUT")
    sha=merged.get("sha","")
    require(merged.get("merged") is True and SHA.fullmatch(sha),"Normal protected merge was not accepted. Nothing was published.")
    # A transient status-storage failure after a real merge must never be
    # interpreted as authorization to merge again. The index refresh also
    # reconciles the exact PR merge if the final status write was interrupted.
    for attempt in range(3):
        try:
            owned(db,release,"merged","Checks passed; deploying the updated website.",pr=number,merge=sha)
            return
        except Exception:
            if attempt==2: raise
            time.sleep(3)


def complete_published(db, target):
    require(SHA.fullmatch(target) and git("rev-parse","HEAD")==target, "Expected verified published checkout.")
    if not db.rows("SELECT name FROM sqlite_master WHERE type='table' AND name='hatri_admin_publications'"):
        return
    for row in db.rows("SELECT p.id,p.merge_sha,p.pr,r.payload FROM hatri_admin_publications p JOIN hatri_admin_release_packages r ON r.id=p.id WHERE p.state IN ('merged','failed','checking') AND (p.merge_sha IS NOT NULL OR (p.pr IS NOT NULL AND p.updated_at>=?))",now()-24*60*60*1000):
        sha=row["merge_sha"]
        if not SHA.fullmatch(sha or ""):
            pr=github("/pulls/"+str(row["pr"]))
            if not (pr.get("merged") is True and pr.get("head",{}).get("ref")=="codex/studio-"+row["id"][:24]
                    and pr.get("head",{}).get("repo",{}).get("full_name")==REPO and pr.get("base",{}).get("ref")=="main"):
                continue
            sha=pr.get("merge_commit_sha","")
            if not SHA.fullmatch(sha): continue
        # A newer successful Pages deploy may contain an earlier merge.
        if subprocess.run(["git","merge-base","--is-ancestor",sha,target],check=False).returncode!=0: continue
        payload=row["payload"]
        import hashlib
        require(hashlib.sha256(payload.encode()).hexdigest()==row["id"],"Published package hash mismatch.")
        package=json.loads(payload)
        for entry in package["entries"]:
            # Do not discard later owner edits made during deployment.
            db.change("DELETE FROM hatri_admin_drafts WHERE id=? AND revision=?",entry["id"],entry["revision"])
        db.change("UPDATE hatri_admin_publications SET state='published',message='Published to Hatri.',merge_sha=?,updated_at=? WHERE id=? AND state IN ('merged','failed','checking')",sha,now(),row["id"])


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action",choices=("claim","publish","fail","published"))
    parser.add_argument("id")
    args=parser.parse_args()
    db=StudioDB()
    if args.action=="published":
        complete_published(db,args.id)
        return
    require(HEX.fullmatch(args.id),"Invalid release ID.")
    if args.action=="claim":
        claim(db,args.id)
        try:
            require(strict_checks(),"Main must have required, strict up-to-date checks enabled before automatic publication.")
        except PublicationError as error:
            mark_failed(db,args.id,str(error))
            raise
    elif args.action=="fail": mark_failed(db,args.id)
    else:
        try: publish(db,args.id)
        except PublicationError as error:
            mark_failed(db,args.id,str(error))
            raise
        except Exception:
            mark_failed(db,args.id)
            raise


if __name__=="__main__":
    main()
