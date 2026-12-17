// 市町村と札幌市の区の名前・読み・中心地を OpenStreetMap から取り、src/places/places.json に書く。
// 市町村の合併や改称があったときだけ、手元で1回実行する。画面からは通信しない。
import { writeFile } from "node:fs/promises";

const query = `[out:json][timeout:120];
area["ISO3166-2"="JP-01"][admin_level=4]->.h;
relation(area.h)[boundary=administrative][admin_level~"^(7|8)$"];
out tags center;
node(area.h)[place~"^(city|town|village|suburb|quarter)$"];
out body;
node(area.h)[place=locality][name="倶知安"];
out body;`;
const response = await fetch("https://overpass-api.de/api/interpreter", {
  method: "POST", body: new URLSearchParams({ data: query }), headers: { "User-Agent": "snowmap-places" },
});
if (!response.ok) throw new Error(`Overpass API: ${response.status}`);
const { elements } = await response.json();

// 2026-12-18 時点で、倶知安町だけは町の点がなく、市街地に「倶知安」の点がある。
const named = ({ name }) => name === "倶知安" ? "倶知安町" : name;
const rank = ["city", "town", "village", "suburb", "quarter", "locality"];
const places = elements.filter(e => e.type === "relation").map(({ tags, center }) => {
  // 面の中心は山中になりやすいので、同じ名前の市街地の点を使う。離れた同名の村は除く。
  const [point] = elements.filter(e => e.type === "node" && named(e.tags) === tags.name
    && Math.abs(e.lat - center.lat) < 0.6 && Math.abs(e.lon - center.lon) < 0.7)
    .sort((a, b) => rank.indexOf(a.tags.place) - rank.indexOf(b.tags.place));
  if (!point) throw new Error(`中心地が見つかりません: ${tags.name}`);
  const ward = tags.admin_level === "8";
  return [ward ? `札幌市${tags.name}` : tags.name, (ward ? "さっぽろし" : "") + tags["name:ja-Hira"],
    Number(point.lon.toFixed(4)), Number(point.lat.toFixed(4))];
});
if (places.length !== 189) throw new Error(`市町村179と札幌市10区のはずが ${places.length} 件`);
places.sort((a, b) => a[1].localeCompare(b[1], "ja"));
await writeFile("src/places/places.json", `[\n${places.map(p => JSON.stringify(p)).join(",\n")}\n]\n`);
