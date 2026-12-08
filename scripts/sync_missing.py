"""Top up data/exam-bank with SU+ files we don't have yet.

Input: a JSON listing of the ExamsBank (from the signed-in browser harvest), a list of
  {"uuid": item_uuid, "h": handle, "t": title, "files": [{"n": name, "id": bitstream_uuid, "sz": bytes, "md5": checksum}]}

Every file whose bitstream uuid is not in manifest.json is downloaded through the
public DSpace API and merged into the manifest (new items appended, new files added
to existing items). Files that need sign-in (401/403) go to restricted.json for the
browser harvest. Then run upload_to_r2.py and `pnpm --filter web-app import:papers`.

Usage:  python scripts/sync_missing.py <listing.json> [data/exam-bank] [--dry-run]
"""
import json
import re
import sys
import time
from pathlib import Path

import requests

API = "https://su-plus.strathmore.edu/server/api"
DELAY = 0.3

args = [a for a in sys.argv[1:] if not a.startswith("--")]
dry_run = "--dry-run" in sys.argv
listing = json.loads(Path(args[0]).read_text(encoding="utf-8"))
bank = Path(args[1] if len(args) > 1 else "data/exam-bank")
papers_dir = bank / "papers"
manifest_path = bank / "manifest.json"
restricted_path = bank / "restricted.json"

manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
restricted = json.loads(restricted_path.read_text(encoding="utf-8")) if restricted_path.exists() else []
by_uuid = {m["uuid"]: m for m in manifest}
have = {f["bitstream_uuid"] for m in manifest for f in m["files"]}

s = requests.Session()
s.headers["User-Agent"] = "exam-bank-archiver/1.0"


def safe(name):
    return re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", name).strip(" .")


todo = [(it, f) for it in listing for f in (it.get("files") or []) if f["id"] not in have]
print(f"{len(listing)} items listed, {len(todo)} files missing locally")
if dry_run:
    for it, f in todo:
        print(f"  {f['n']}")
    sys.exit(0)

ok = locked = failed = 0
for n, (it, f) in enumerate(todo, 1):
    dest = papers_dir / safe(f["n"] or f"{f['id']}.pdf")
    if dest.exists() and dest.stat().st_size != f["sz"]:
        dest = papers_dir / f"{dest.stem} [{f['id'][:8]}]{dest.suffix}"
    if not (dest.exists() and dest.stat().st_size == f["sz"]):
        try:
            r = s.get(f"{API}/core/bitstreams/{f['id']}/content", stream=True, timeout=120)
            if r.status_code in (401, 403):
                restricted.append({"title": it["t"], "file": f["n"], "bitstream_uuid": f["id"], "item_uuid": it["uuid"]})
                locked += 1
                print(f"[{n}/{len(todo)}] RESTRICTED {f['n']}")
                continue
            r.raise_for_status()
            tmp = dest.with_suffix(dest.suffix + ".part")
            with open(tmp, "wb") as out:
                for chunk in r.iter_content(65536):
                    out.write(chunk)
            tmp.replace(dest)
        except requests.RequestException as e:
            failed += 1
            print(f"[{n}/{len(todo)}] FAILED {f['n']}: {e}")
            continue
        time.sleep(DELAY)
    entry = by_uuid.get(it["uuid"])
    if entry is None:
        entry = {"uuid": it["uuid"], "handle": it["h"], "title": it["t"],
                 "course_code": None, "year": None, "date_added": None,
                 "uri": f"http://hdl.handle.net/{it['h']}" if it.get("h") else None, "files": []}
        manifest.append(entry)
        by_uuid[it["uuid"]] = entry
    entry["files"].append({"file": dest.name, "bitstream_uuid": f["id"], "size_bytes": f["sz"], "checksum": f.get("md5")})
    ok += 1
    print(f"[{n}/{len(todo)}] ok {dest.name}")
    if ok % 50 == 0:  # checkpoint so an interrupted run keeps its progress
        manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")

manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
restricted_path.write_text(json.dumps(restricted, indent=2, ensure_ascii=False), encoding="utf-8")
print(f"Done: {ok} downloaded, {locked} need sign-in (restricted.json), {failed} failed")
