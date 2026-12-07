"""Index twisty puzzle names and specimen links from a local Jaap gallery.htm snapshot.

Usage: python scripts/import-collection.py /path/to/gallery.htm
Source: https://www.jaapsch.net/puzzles/gallery.htm
Photographs are linked to their original host and are not copied into Cube.
"""
import html
import json
import sys
from pathlib import Path
from urllib.parse import quote

source = Path(sys.argv[1]).read_bytes().decode("latin-1")
table = source.split("var imagelist = [", 1)[1].split("\n];", 1)[0]
indexed = {}
for line in table.splitlines():
    if not line.lstrip().startswith("["):
        continue
    name, image, _, article, tags, *_ = json.loads(line.strip().rstrip(","))
    twisty = any(16 <= tag <= 23 or tag == 25 for tag in tags)
    if not twisty or any(tag in (2, 26, 27, 28, 32) for tag in tags):
        continue
    name = html.unescape(name).strip()
    key = name.casefold()
    entry = indexed.setdefault(key, dict(name=name, article="", photos=[]))
    if article and not entry["article"]:
        entry["article"] = article
    photo = quote(html.unescape(image), safe="()'-")
    if photo not in entry["photos"]:
        entry["photos"].append(photo)
out = Path("src/catalog/collection.json")
out.write_text(json.dumps(list(indexed.values()), ensure_ascii=False, separators=(",", ":"))+"\n")
print(f"{len(indexed)} distinct names, {sum(len(x['photos']) for x in indexed.values())} source photographs")
