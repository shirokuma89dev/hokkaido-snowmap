import { readFile } from "node:fs/promises";
import { parseSegments, statuses } from "./parse.mjs";

const rows = JSON.parse(await readFile(process.argv[2], "utf8"));
const features = parseSegments(rows);
const legend = statuses.map(({ label, color }) => {
  const count = features.filter(f => f.properties.label === label).length;
  return `<span style="border-left:5px solid ${color}">${label} ${count}件</span>`;
});

console.log(`<!doctype html>
<html lang="ja">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>石狩・空知 除雪実績の取り込み検証</title>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>
body{margin:0;height:100dvh;display:flex;flex-direction:column;font:14px system-ui}
header{padding:12px;display:flex;flex-wrap:wrap;gap:10px}
span{padding-left:6px}
#map{flex:1}
</style>
<header>
<a href="https://info-road.hdb.hkd.mlit.go.jp/snowplow/pc/view_01.html?ido=43.34&keido=141.67&area=7&zoom=12">北海道開発局</a>
石狩・空知（非公式加工・保存データ・更新時刻不明）
${legend.join("")}
</header>
<div id="map"></div>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<script>
const map = L.map("map").setView([43.34,141.67], 12);
L.tileLayer("https://cyberjapandata.gsi.go.jp/xyz/pale/{z}/{x}/{y}.png", {
  attribution: '<a href="https://maps.gsi.go.jp/development/ichiran.html">地理院タイル</a>',
  maxZoom: 16
}).addTo(map);
const roads = L.geoJSON(${JSON.stringify(features)}, {
  style: f => ({color: f.properties.color, weight: 4}),
  onEachFeature: (f, layer) => layer.bindPopup(f.properties.label)
}).addTo(map);
if (roads.getBounds().isValid()) map.fitBounds(roads.getBounds(), {padding:[24,24], maxZoom:12});
</script>
</html>`);
