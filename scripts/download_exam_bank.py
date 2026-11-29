"""Bulk-download the Strathmore SU+ exam bank via the DSpace 7 REST API.

Usage:  python download_exam_bank.py [output_dir]

Writes every PDF into <output_dir>/papers/ and a manifest.json with metadata
(title, course code, year, handle, file name, size) ready for a database import.
Safe to re-run: files already downloaded with the right size are skipped.
"""
import json
import re
import sys
import time
from pathlib import Path

import requests

API = "https://su-plus.strathmore.edu/server/api"
SCOPE = "c7205d4c-0386-4bca-8f9a-88b689b1cdbd"
PAGE_SIZE = 100
DELAY = 0.3  # seconds between requests, to be gentle on the server

out = Path(sys.argv[1] if len(sys.argv) > 1 else "exam-bank")
papers_dir = out / "papers"
papers_dir.mkdir(parents=True, exist_ok=True)

s = requests.Session()
s.headers["User-Agent"] = "exam-bank-archiver/1.0"


def get(url, **kw):
    for attempt in range(4):
        try:
            r = s.get(url, timeout=60, **kw)
            r.raise_for_status()
            return r
        except requests.RequestException as e:
            if attempt == 3:
                raise
            print(f"  retry ({e})")
            time.sleep(2 * (attempt + 1))


def meta(md, key):
    vals = md.get(key) or []
    return vals[0]["value"] if vals else None


def safe(name):
    return re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", name).strip(" .")


def all_items():
    page = 0
    while True:
        r = get(f"{API}/discover/search/objects",
                params={"scope": SCOPE, "dsoType": "ITEM", "size": PAGE_SIZE, "page": page})
        res = r.json()["_embedded"]["searchResult"]
        for obj in res["_embedded"]["objects"]:
            yield obj["_embedded"]["indexableObject"]
        if page + 1 >= res["page"]["totalPages"]:
            break
        page += 1
        time.sleep(DELAY)


manifest = []
restricted = []
items = list(all_items())
print(f"Found {len(items)} items")

for i, item in enumerate(items, 1):
    md = item["metadata"]
    title = item["name"] or meta(md, "dc.title") or item["uuid"]
    code = re.match(r"\s*([A-Z]{2,5}\s?\d{3,4})", title)
    bundles = get(f"{API}/core/items/{item['uuid']}/bundles").json()["_embedded"]["bundles"]
    original = [b for b in bundles if b["name"] == "ORIGINAL"]
    files = []
    for b in original:
        bits = get(f"{API}/core/bundles/{b['uuid']}/bitstreams", params={"size": 100}).json()
        for bs in bits["_embedded"]["bitstreams"]:
            fname = safe(bs["name"] or f"{bs['uuid']}.pdf")
            dest = papers_dir / fname
            if dest.exists() and dest.stat().st_size != bs["sizeBytes"]:
                # name clash with a different file: disambiguate
                dest = papers_dir / f"{dest.stem} [{bs['uuid'][:8]}]{dest.suffix}"
            if dest.exists() and dest.stat().st_size == bs["sizeBytes"]:
                status = "skip"
            else:
                try:
                    r = get(f"{API}/core/bitstreams/{bs['uuid']}/content", stream=True)
                except requests.HTTPError as e:
                    if e.response is not None and e.response.status_code in (401, 403):
                        restricted.append({"title": title, "file": bs["name"], "bitstream_uuid": bs["uuid"],
                                           "item_uuid": item["uuid"]})
                        print(f"[{i}/{len(items)}] RESTRICTED {bs['name']}")
                        continue
                    raise
                tmp = dest.with_suffix(dest.suffix + ".part")
                with open(tmp, "wb") as f:
                    for chunk in r.iter_content(65536):
                        f.write(chunk)
                tmp.replace(dest)
                status = "ok"
                time.sleep(DELAY)
            files.append({"file": dest.name, "bitstream_uuid": bs["uuid"],
                          "size_bytes": bs["sizeBytes"], "checksum": (bs.get("checkSum") or {}).get("value")})
            print(f"[{i}/{len(items)}] {status} {dest.name}")
    manifest.append({
        "uuid": item["uuid"],
        "handle": item.get("handle"),
        "title": title,
        "course_code": code.group(1).replace(" ", " ") if code else None,
        "year": meta(md, "dc.date.issued"),
        "date_added": meta(md, "dc.date.accessioned"),
        "uri": meta(md, "dc.identifier.uri"),
        "files": files,
    })
    time.sleep(DELAY)

(out / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
(out / "restricted.json").write_text(json.dumps(restricted, indent=2, ensure_ascii=False), encoding="utf-8")
print(f"Restricted (need sign-in): {len(restricted)}")
n = sum(len(m["files"]) for m in manifest)
print(f"Done: {len(manifest)} items, {n} files -> {papers_dir.resolve()}")
