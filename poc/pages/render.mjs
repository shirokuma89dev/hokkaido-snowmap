import { statuses } from "../../src/hkd/parse.ts";

function escapeText(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function districtList({ asOf, districts }) {
  const rows = districts.map(({ name, period, status, reason }) =>
    `<li><strong>${escapeText(name)}</strong><br>${escapeText(period)} ${escapeText(status)} ${escapeText(reason)}</li>`
  );
  return `<details>
<summary>札幌市 新雪除雪の出動情報（${districts.length}地区） ${escapeText(asOf)}</summary>
<a href="https://www4.city.sapporo.jp/cgi-bin/kensetsu/yuki/jyosetsu.cgi">札幌市</a> 地区単位の出動状況
<ul>${rows.join("")}</ul>
</details>`;
}

export function renderPage(features, dispatch, demo = false) {
  const legend = statuses.map(({ label, color }) => {
    const count = features.filter(f => f.properties.label === label).length;
    return `<span style="border-left:5px solid ${color}">${label} ${count}件</span>`;
  });

  return `<!doctype html>
<html lang="ja">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>北海道の除雪情報</title>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<style>
body{margin:0;height:100dvh;display:flex;flex-direction:column;font:14px system-ui}
header{padding:12px;display:flex;flex-wrap:wrap;gap:10px}
span{padding-left:6px}
#map{flex:1;min-height:35vh}
details{padding:10px;max-height:40dvh;overflow:auto}
summary{cursor:pointer}
li{margin-bottom:10px}
</style>
<header>
${demo ? "<strong>デモ（合成データ）</strong>" : ""}
<a href="https://info-road.hdb.hkd.mlit.go.jp/snowplow/pc/view_01.html?ido=43.34&keido=141.67&area=7&zoom=12">北海道開発局</a>
石狩・空知（非公式加工・保存データ・更新時刻不明）
${legend.join("")}
</header>
<div id="map"></div>
${dispatch ? districtList(dispatch) : ""}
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
</html>`;
}
