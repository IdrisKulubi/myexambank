"""Merge tar batches saved by the signed-in browser harvest into data/exam-bank.

Batches are saved to ~/Downloads as suplus-batch-NNN.tar by the browser harvest;
each is checked for the tar "ustar" magic before merging.

Usage:  python scripts/merge_browser_batches.py [downloads_dir] [data/exam-bank]
"""
import json
import re
import shutil
import sys
import tarfile
from pathlib import Path

downloads = Path(sys.argv[1] if len(sys.argv) > 1 else Path.home() / "Downloads")
bank = Path(sys.argv[2] if len(sys.argv) > 2 else "data/exam-bank")
papers = bank / "papers"
done_dir = bank / "batches"
done_dir.mkdir(parents=True, exist_ok=True)

manifest_path = bank / "manifest.json"
manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
by_uuid = {m["uuid"]: m for m in manifest}
restricted_path = bank / "restricted.json"
restricted = json.loads(restricted_path.read_text(encoding="utf-8")) if restricted_path.exists() else []


def safe(name):
    return re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", name).strip(" .")


def is_tar(p: Path):
    try:
        with open(p, "rb") as f:
            f.seek(257)
            return f.read(5) == b"ustar"
    except OSError:
        return False


# Only finished downloads: the browser writes *.tmp while a file is still saving.
candidates = [p for p in downloads.glob("suplus-batch-*.tar") if p.is_file() and is_tar(p)]
print(f"Found {len(candidates)} batch archives in {downloads}")
added_items = added_files = 0
fetched_restricted = set()

for arc in sorted(candidates, key=lambda p: p.stat().st_mtime):
    with tarfile.open(arc) as tf:
        batch = json.load(tf.extractfile("manifest.json"))
        for rec in batch:
            files = []
            for f in rec["files"]:
                data = tf.extractfile(f["tar_path"]).read()
                dest = papers / safe(f["name"])
                if dest.exists() and dest.stat().st_size != len(data):
                    dest = papers / f"{dest.stem} [{f['bitstream_uuid'][:8]}]{dest.suffix}"
                if not dest.exists():
                    dest.write_bytes(data)
                files.append({"file": dest.name, "bitstream_uuid": f["bitstream_uuid"],
                              "size_bytes": len(data), "checksum": f.get("checksum")})
                fetched_restricted.add(f["bitstream_uuid"])
                added_files += 1
            existing = by_uuid.get(rec["uuid"])
            if existing:  # restricted files of an already-known item
                have = {x["bitstream_uuid"] for x in existing["files"]}
                existing["files"].extend(x for x in files if x["bitstream_uuid"] not in have)
            else:
                entry = {"uuid": rec["uuid"], "handle": rec.get("handle"), "title": rec["title"],
                         "year": rec.get("year"), "date_added": rec.get("date_added"),
                         "uri": rec.get("uri"), "files": files, "access": "signed_in"}
                manifest.append(entry)
                by_uuid[rec["uuid"]] = entry
                added_items += 1
    target = done_dir / (arc.stem + ".tar")
    shutil.move(str(arc), str(target))

restricted = [r for r in restricted if r["bitstream_uuid"] not in fetched_restricted]
manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
restricted_path.write_text(json.dumps(restricted, indent=2, ensure_ascii=False), encoding="utf-8")
print(f"Added {added_items} items, {added_files} files. Manifest now {len(manifest)} items, "
      f"{sum(len(m['files']) for m in manifest)} files. Still restricted: {len(restricted)}")
