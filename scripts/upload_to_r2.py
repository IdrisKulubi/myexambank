"""Upload downloaded exam papers to Cloudflare R2 and build a Convex import file.

Prereqs:  pip install boto3
Env vars (from Cloudflare dashboard -> R2 -> Manage API tokens):
  R2_ENDPOINT          https://<account_id>.r2.cloudflarestorage.com
  R2_ACCESS_KEY_ID
  R2_SECRET_ACCESS_KEY
  R2_BUCKET            e.g. myexambank

Usage:
  python scripts/upload_to_r2.py [data/exam-bank]
  cd packages/backend && npx convex import --table papers --replace ../../data/papers.jsonl

Each PDF is stored at key  papers/<bitstream_uuid>.pdf . Already-uploaded keys
(same size) are skipped, so the script is safe to re-run.
"""
import json
import os
import re
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import boto3

src = Path(sys.argv[1] if len(sys.argv) > 1 else "data/exam-bank")
manifest = json.loads((src / "manifest.json").read_text(encoding="utf-8"))
out_path = src.parent / "papers.jsonl"

def load_env_file(path: Path):
    """Fill missing R2_* vars from apps/web/.env.local (never printed)."""
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        m = re.match(r"\s*(R2_[A-Z_]+)\s*=\s*(.*?)\s*$", line)
        if m and not os.environ.get(m.group(1)):
            os.environ[m.group(1)] = m.group(2).strip("'\"")


load_env_file(Path(__file__).resolve().parent.parent / "apps" / "web" / ".env.local")
env = {k: os.environ.get(k) for k in ("R2_ENDPOINT", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET")}
missing = [k for k, v in env.items() if not v]
if missing:
    sys.exit(f"Missing env vars: {', '.join(missing)}")

s3 = boto3.client(
    "s3",
    endpoint_url=env["R2_ENDPOINT"],
    aws_access_key_id=env["R2_ACCESS_KEY_ID"],
    aws_secret_access_key=env["R2_SECRET_ACCESS_KEY"],
    region_name="auto",
)
bucket = env["R2_BUCKET"]

CONTENT_TYPES = {
    ".pdf": "application/pdf",
    ".doc": "application/msword",
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
}
MONTHS = "January February March April May June July August September October November December".split()
# "BEE 3102", "BEE3102", and joint codes like "BIS/BAA 1101" (first prefix wins)
CODE_RE = re.compile(r"^\s*([A-Z]{2,6})(?:/[A-Z]{2,6})*\s*(\d{3,5}[A-Z]?)\b")
# "July 2023", "Dec 2006", "Sept 2019" ... (the last date in the file name wins)
DATE_RE = re.compile(r"\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s*((?:19|20)\d\d)|\b((?:19|20)\d\d)\b", re.I)


def parse(title: str, file_name: str):
    """'BEE 3102 - Electromagnetic fields' + '... - July 2023.pdf' -> parts."""
    title = re.sub(r"\s+", " ", title).strip()
    if not CODE_RE.match(title):
        # Item title has no code (or is blank): fall back to the file name, minus the date part
        from_file = re.sub(r"\s+", " ", Path(file_name).stem).rsplit(" - ", 1)[0].strip()
        if CODE_RE.match(from_file) or not title:
            title = from_file
    m = CODE_RE.match(title)
    prefix, number = (m.group(1), m.group(2)) if m else (None, None)
    course_code = f"{prefix} {number}" if m else None
    parts = [p.strip() for p in re.split(r"\s*-\s+", title)]
    course_name = parts[1] if m and len(parts) > 1 else title
    stem = re.sub(r"\s+", " ", Path(file_name).stem)
    dates = list(DATE_RE.finditer(stem))
    year = month = None
    if dates:
        d = dates[-1]
        year = int(d.group(2) or d.group(3))
        if d.group(1):
            month = next(mo for mo in MONTHS if mo.lower().startswith(d.group(1).lower()))
    sitting = f"{month} {year}" if month else (str(year) if year else None)
    kind = "cat" if re.search(r"\bcat\b", stem.lower()) else "exam"
    return prefix, course_code, course_name, year, month, sitting, kind


# What is already in the bucket (key -> size), so re-runs skip finished uploads.
existing = {}
for page in s3.get_paginator("list_objects_v2").paginate(Bucket=bucket, Prefix="papers/"):
    for o in page.get("Contents", []):
        existing[o["Key"]] = o["Size"]

rows, todo, missing = [], [], 0
seen = set()  # SU+ has some identical files attached twice; keep one copy
for item in manifest:
    for f in item["files"]:
        dedupe_key = f.get("checksum") or f["file"]
        if dedupe_key in seen:
            continue
        seen.add(dedupe_key)
        path = src / "papers" / f["file"]
        if not path.exists():
            missing += 1
            print(f"MISSING {path.name}")
            continue
        ext = path.suffix.lower() or ".pdf"
        key = f"papers/{f['bitstream_uuid']}{ext}"
        size = path.stat().st_size
        if existing.get(key) != size:
            todo.append((path, key, CONTENT_TYPES.get(ext, "application/octet-stream")))
        prefix, code, name, year, month, sitting, kind = parse(item["title"], f["file"])
        row = {
            "title": item["title"].strip() or (f"{code} - {name}" if code else name),
            "courseName": name,
            "kind": kind,
            "r2Key": key,
            "fileName": f["file"],
            "sizeBytes": size,
            "source": "su_plus",
            "sourceId": f["bitstream_uuid"],
            "searchText": " ".join(x for x in [code, code.replace(" ", "") if code else None, name, sitting,
                                               "CAT" if kind == "cat" else None] if x),
        }
        # Convex has no undefined: omit optional fields instead of writing null
        for k, v in {"coursePrefix": prefix, "courseCode": code, "year": year, "month": month,
                     "sitting": sitting, "sourceUrl": item.get("uri")}.items():
            if v is not None:
                row[k] = v
        rows.append(row)

print(f"{len(rows)} unique files, {len(rows) - len(todo)} already in R2, {len(todo)} to upload")


def upload(job):
    path, key, content_type = job
    for attempt in range(4):
        try:
            s3.upload_file(str(path), bucket, key, ExtraArgs={"ContentType": content_type})
            return None
        except Exception as e:  # noqa: BLE001 - retry any transient network error
            err = e
    return f"{key}: {err}"


errors = []
with ThreadPoolExecutor(max_workers=8) as pool:
    for n, result in enumerate(pool.map(upload, todo), 1):
        if result:
            errors.append(result)
        if n % 200 == 0 or n == len(todo):
            print(f"  uploaded {n}/{len(todo)} ({len(errors)} errors)", flush=True)

out_path.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows), encoding="utf-8")
print(f"Done. Uploaded {len(todo) - len(errors)}, errors {len(errors)}, missing {missing}. "
      f"Wrote {len(rows)} rows -> {out_path}")
for e in errors[:20]:
    print("ERROR", e)
