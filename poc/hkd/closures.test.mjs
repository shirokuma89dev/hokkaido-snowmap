import assert from "node:assert/strict";
import test from "node:test";
import { matchClosures, prepareClosures, roadDetails, unlocated } from "../../src/hkd/closures.mjs";
import { closuresInView } from "../../src/closures.ts";

// 合成データ
const geometry = { type: "LineString", coordinates: [[141, 43], [142, 43]] };
const row = {
  kisei_jishi_jyokyo: "1", kisei_naiyo_cd: "01", kisei_naiyo_shosai_cd: "002",
  same_tukokisei_info_id: "abc", geo_json: JSON.stringify({ geometry }),
};

test("公式の冬期区分と形状が一致したときだけ冬期扱いにする", () => {
  const names = roadDetails('<td id="tukoKiseiDetailabc"><td class="smt_ud2 ">道道1号</td>');
  for (const [change, kind] of [
    [{}, "winter"],
    [{ kisei_naiyo_shosai_cd: "000" }, "regular"],
    [{ kisei_jishi_jyokyo: "2" }, "unknown"],
    [{ kisei_naiyo_cd: "04" }, "unknown"],
    [{ geo_json: '{"geometry":null}' }, "unknown"],
  ]) {
    const feature = { geometry, properties: { truck: false, kind: "unknown" } };
    matchClosures([feature], [{ ...row, ...change }], names);
    assert.equal(feature.properties.kind, kind);
    if (kind === "winter") assert.equal(feature.properties.name, "道道1号");
  }
});

test("種別不明でも大型車の区別を保ち、座標なしは除外する", async () => {
  const data = await prepareClosures(async url => {
    if (url.endsWith("nationalHighway.json")) return JSON.stringify([
      { rst_code: 8, gis_multiline: "LINESTRING(141 43,142 43)", ipoint: "POINT(141 43)" },
      { rst_code: 1, gis_multiline: null, ipoint: null },
    ]);
    return "[]";
  });
  assert.equal(data.missing, 1);
  assert.equal(data.features[0].properties.label, "国道 大型車通行止め（種別未確認）");
});

test("公式一覧の重複と車線規制を除き、地図未照合の通行止めだけを残す", async () => {
  const entry = (id, icon) => `<td id="tukoKiseiDetail${id}"><img src="${icon}.png"></td><td class="smt_ud2 ">道道1号</td>`;
  const html = entry("abc","icon_stop_winter").repeat(2) + entry("def","icon_stop") + entry("fff","icon_kisei_shasen");
  assert.deepEqual(unlocated(html, [{ properties: { id: "def" } }]),
    [{ id: "abc", name: "道道1号", winter: true }]);
});

test("公式一覧の改行で入った路線名の空白だけを詰める", () => {
  const names = roadDetails('<td id="tukoKiseiDetailabc"><td class="smt_ud2 ">道道1号<br> 例示長名\n線</td><td id="tukoKiseiDetaildef"><td class="smt_ud2 ">国道2号</td>');
  assert.deepEqual([...names.values()].map(road => road.name), ["道道1号 例示長名線", "国道2号"]);
});

test("範囲内の規制を路線ごとにまとめ、冬期以外と近い順を優先する", () => {
  const road = (name, kind, lon, note = "通行止め") => ({ type: "Feature",
    geometry: { type: "LineString", coordinates: [[lon, 43], [lon + 0.1, 43]] },
    properties: { name, kind, label: `${name} ${note}`, point: [lon, 43] } });
  const view = { west: 140, east: 142, south: 42, north: 44, center: [141, 43] };
  const closures = [road("冬", "winter", 141, "冬期通行止め"), road("遠", "regular", 141.5), road("近", "unknown", 141.2, "大型車通行止め（種別未確認）"),
    road("遠", "regular", 141.6), road("外", "regular", 143)];
  assert.deepEqual(closuresInView(closures, view).map(r => [r.name, r.note, r.at[0]]),
    [["近", "大型車通行止め（種別未確認）", 141.2], ["遠", "", 141.5], ["冬", "冬期通行止め", 141]]);
});

test("規制の市町村、理由、解除予定を取り出し、未定と欄なしを区別する", () => {
  const entry = (id, from, to, date, time) => `<td id="tukoKiseiDetail${id}"><td class="smt_ud2 ">道道1号</td>
    <td class="smt_ud3 ">始：${from}</td><td class="smt_ud5 ">2026/01/01</td><td class="smt_ud5 ">${date}</td>
    <td class="smt_ud8 ">落石<span id="genin" class="strFull">落石のおそれ</span></td>
    <td class="smt_ud4 ">終：${to}</td><td class="smt_ud6 ">09:00</td><td class="smt_ud6 ">${time}</td>`;
  const roads = roadDetails(entry("a", "例示郡乙町１", "甲市２", "2026/12/25", "17:00")
    + entry("b", "余市郡余市町栄", "余市町港", "--/--/--", "--:--:--") + '<td id="tukoKiseiDetailc"><td class="smt_ud2 ">道道2号</td>');
  assert.deepEqual(roads.get("a"), { name: "道道1号", from: "例示郡乙町1", to: "甲市2", place: "乙町〜甲市", reason: "落石のおそれ", until: "2026-12-25T17:00" });
  assert.equal(roads.get("b").place, "余市町");
  assert.equal(roads.get("b").until, null);
  assert.deepEqual(roads.get("c"), { name: "道道2号" });
});

test("公式一覧にある新規の通行止めだけを詳細から取得し、点を線に変換しない（合成）", async () => {
  const { liveClosures } = await import("../../src/hkd/closures.mjs");
  const item = id => '<td id="tukoKiseiDetail' + id + '"><img src="icon_stop.png"><td class="smt_ud2 ">国道5号</td>';
  async function download(url) {
    assert.ok(url.startsWith("https://www.road-info-prvs.mlit.go.jp/roadinfo/"));
    if (url.endsWith(".js")) return 'CREATE_JSON_PATH = "./../backup/123/abc/"';
    if (url.includes("List")) return '<div id="tukoKiseiGroup">' + item("aa") + item("bb") + "</div>";
    if (!url.includes("Detail")) return 'src="../backup/123/abc/file.js"';
    const id = url.includes("_aa.") ? "aa" : "bb";
    const geoJson = JSON.stringify({ geometry: id === "aa" ? geometry : { type: "Point", coordinates: [141, 43] } });
    return `<input id="mapData_${id}" value='${JSON.stringify({ geoJson, marker: { point: [141, 43] } })}'>`;
  }
  const result = await liveClosures([{ properties: { id: "ff" } }], download);
  assert.deepEqual(result.features.map(f => f.properties.id), ["aa"]);
  assert.deepEqual(result.unmapped.map(f => f.id), ["bb"]);
  await assert.rejects(liveClosures([], url => url.includes("List") ? "" : download(url)), /規制一覧/);
});

test("冬期規制の線は同一区間だけ翌日まで再利用する（合成）", async () => {
  const { liveClosures } = await import("../../src/hkd/closures.mjs");
  let end = "乙町";
  const download = async url => {
    if (url.endsWith(".js")) return 'CREATE_JSON_PATH = "./../backup/123/abc/"';
    if (url.includes("List")) return '<div id="tukoKiseiGroup"><td id="tukoKiseiDetailaa"><img src="icon_stop_winter.png"><td class="smt_ud2 ">国道5号</td><td class="smt_ud3 ">甲町</td><td class="smt_ud4 ">' + end + '</td></div>';
    if (url.includes("TokiTuko")) throw new Error("冬期メッシュ照会");
    return 'src="../backup/123/abc/file.js"';
  };
  const previous = [{ geometry, properties: { id: "aa", kind: "winter", name: "国道5号", from: "甲町", to: end, point: [141, 43] } }];
  const last = "2026-12-01T00:00:00Z";
  const load = ms => liveClosures(previous, download, last, new Date(Date.parse(last) + ms));
  const cached = await load(86399999);
  assert.equal(cached.winterCheckedAt, last);
  assert.deepEqual(cached.features[0].geometry, geometry);
  await assert.rejects(load(86400000), /冬期メッシュ照会/);
  end = "丙町";
  await assert.rejects(load(600000), /冬期メッシュ照会/);
});
