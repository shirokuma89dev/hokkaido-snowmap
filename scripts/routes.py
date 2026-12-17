"""Build a static road index from a Geofabrik Hokkaido OSM extract."""
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

import osmium
from shapely import MultiLineString, line_merge, get_parts

out = Path("public/data/routes")
out.mkdir(parents=True, exist_ok=True)
lines = defaultdict(list)
names = defaultdict(Counter)
minor = defaultdict(list)
roads = (osmium.FileProcessor(sys.argv[1]).with_locations("sparse_mem_array")
         .with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
         .with_filter(osmium.filter.KeyFilter("highway"))
         .with_filter(osmium.filter.KeyFilter("ref")))
for way in roads:
    kind = way.tags["highway"]
    if kind not in {"trunk", "primary", "secondary", "tertiary", "unclassified"}:
        continue
    name = way.tags.get("name:ja") or way.tags.get("name", "")
    # 日本のOSMで一般国道はtrunk、道道は主にprimary/secondary。
    prefix = "国道" if kind == "trunk" else "道道"
    for ref in way.tags["ref"].split(";"):
        if not re.fullmatch(r"[1-9][0-9]{0,3}", ref):
            continue
        key = prefix + ref + "号"
        points = [(n.lon, n.lat) for n in way.nodes if n.location.valid()]
        if len(points) < 2:
            continue
        if kind in {"tertiary", "unclassified"}:
            minor[key].append((points, name))
            continue
        lines[key].append(points)
        if prefix == "道道" and name.endswith("線") and not name.startswith(("国道", "道道")):
            names[key][name] += len(points)

# ref は町道などでも使われる。主要区間がある番号では同名、または
# 主要区間からつながる補助区間だけを採用し、途中の橋も残す。
for key, pending in minor.items():
    nodes = {pt for part in lines[key] for pt in part}
    standalone = not nodes
    while pending:
        remaining = []
        for points, name in pending:
            if standalone or name in names[key] or not nodes.isdisjoint(points):
                lines[key].append(points)
                nodes.update(points)
                if name.endswith("線") and not name.startswith(("国道", "道道")):
                    names[key][name] += len(points)
            else:
                remaining.append((points, name))
        if len(remaining) == len(pending):
            break
        pending = remaining

def save(file, data):
    (out / file).write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf8")

index = {}
for key, parts in lines.items():
    merged = line_merge(MultiLineString(parts)).simplify(0.000035)
    coords = [[[round(x, 6), round(y, 6)] for x, y in line.coords] for line in get_parts(merged)]
    if coords:
        save(key + ".json", coords)
        index[key] = names[key].most_common(1)[0][0] if names[key] else ""
# 国道のnameには区間名や重複する別の国道名も入る。全線の名称として使わない。
if "国道5号" in index:
    index["国道5号"] = "札幌〜小樽〜函館"
save("index.json", index)
print(len(index), "routes")
