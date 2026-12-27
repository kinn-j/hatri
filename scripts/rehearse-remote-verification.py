"""Exercise the remote verification logic on the full actual SQL package."""
import json
import sqlite3
import sys
import tempfile
import importlib.util
from pathlib import Path
root=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("remote",root/"verify-remote-d1.py")
remote=importlib.util.module_from_spec(spec)
spec.loader.exec_module(remote)
directory=Path(sys.argv[1])
report=json.loads((directory/"normalized-verification.json").read_text(encoding="utf-8"))
with tempfile.TemporaryDirectory() as tmp:
    with sqlite3.connect(Path(tmp)/"test.sqlite") as db:
        db.execute("PRAGMA foreign_keys=ON")
        db.executescript((directory/"catalogue-normalized.sql").read_text(encoding="utf-8"))
        db.row_factory=sqlite3.Row
        query=lambda sql,params:[dict(r) for r in db.execute(sql,params)]
        assert remote.rehearsal_state(query,report["snapshot"])=="normalized"
        result=remote.verify(report,query)
        db.execute("UPDATE catalog_v_recipes SET payload='{}' WHERE snapshot=? AND id=(SELECT MIN(id) FROM catalog_v_recipes WHERE snapshot=?)",(report["snapshot"],report["snapshot"]))
        try:remote.verify(report,query)
        except ValueError:pass
        else:raise AssertionError("corrupted row was accepted")
        print(json.dumps({**result,"mode":"sqlite","corruptionRejected":True}))

spec=importlib.util.spec_from_file_location("ios",root/"prepare-ios-catalogue.py")
ios=importlib.util.module_from_spec(spec)
spec.loader.exec_module(ios)
with sqlite3.connect(":memory:") as db:
    db.row_factory=sqlite3.Row
    db.execute("PRAGMA foreign_keys=ON")
    def query(sql,params):
        assert "OFFSET" not in sql.upper()
        return [dict(r) for r in db.execute(sql,params)]
    snap=report["snapshot"]
    assert remote.rehearsal_state(query,snap)=="absent"
    db.executescript(ios.prepare(directory))
    assert remote.rehearsal_state(query,snap)=="packed"
    assert remote.verify(report,query,packed=True)==result
    assert not db.execute("PRAGMA foreign_key_check").fetchall()
    assert db.total_changes<10000
    try:remote.rehearsal_state(query,"other")
    except ValueError:pass
    else:raise AssertionError("second same-day import allowed")
    db.execute("UPDATE hatri_rehearsal_links SET imported='2000-01-01'")
    assert remote.rehearsal_state(query,"other")=="absent"
    db.execute("DELETE FROM hatri_rehearsal_links WHERE part=0")
    try:remote.verify(report,query,packed=True)
    except ValueError:pass
    else:raise AssertionError("missing compact rows accepted")
    assert remote.rehearsal_state(query,snap)!="absent"
