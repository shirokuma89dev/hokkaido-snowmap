import assert from "node:assert/strict";
import test from "node:test";
import { closuresInView } from "../../src/closures.ts";
import { latest } from "../../src/hkd/status.ts";
import { findPlaces, nearestPlace, places, placeZoom } from "../../src/places/places.ts";

test("市町村と区を、漢字・ひらがな・カタカナの一部から探す", () => {
  assert.equal(places.length, 189);
  for (const text of ["旭川", "あさひかわ", "アサヒカワ", " 旭川市 "]) assert.equal(findPlaces(text)[0].name, "旭川市");
  assert.equal(findPlaces("手稲")[0].name, "札幌市手稲区");
  assert.equal(findPlaces("札幌市")[0].name, "札幌市");
  assert.deepEqual(findPlaces("東京都"), []);
  assert.deepEqual(findPlaces(" "), []);
});

test("拡大したときだけ札幌市を区で答える", () => {
  assert.equal(nearestPlace([141.3544, 43.0618], 11.49).name, "札幌市");
  assert.match(nearestPlace([141.3544, 43.0618], 11.5).name, /^札幌市.+区$/);
});

test("札幌市と全10区を検索後もそれぞれの名前でお気に入り登録できる", () => {
  const names = ["札幌市", ...places.filter(p => p.name.endsWith("区")).map(p => p.name)];
  assert.equal(names.length, 11);
  for (const name of names) {
    const place = findPlaces(name)[0];
    assert.equal(nearestPlace(place.at, placeZoom(place.name)).name, name);
  }
});

// 合成データ
const snow = (colorClass, coordinates) => ({ type: "Feature", properties: { colorClass }, geometry: { type: "LineString", coordinates } });
const view = { west: 141, east: 142, south: 43, north: 44, center: [141.5, 43.5], zoom: 10 };

test("範囲内のいちばん新しい実績を選び、実績なしと作業中を区別する", () => {
  const far = snow(0, [[144, 43], [144.1, 43]]);
  assert.equal(latest([far], view), null);
  assert.deepEqual(latest([far], { ...view, east: 150 }), { colorClass: 0, at: [144, 43] });
  // 両端が範囲の外でも、線が範囲を横切れば数える。
  assert.equal(latest([snow(2, [[141.2, 43.2], [141.3, 43.3]]), snow(1, [[140, 43.5], [143, 43.5]])], view).colorClass, 1);
  // 対象の町を絞ると、隣町の新しい実績は選ばない。
  const next = snow(0, [[141.9, 43.9], [141.95, 43.9]]), own = snow(2, [[141.5, 43.5], [141.6, 43.5]]);
  assert.equal(latest([next, own], view).colorClass, 0);
  assert.deepEqual(latest([next, own], view, ([lon]) => lon < 141.8), { colorClass: 2, at: [141.5, 43.5] });
});

test("拡大して頂点が画面の外に出た通行止めも数える", () => {
  const closure = { type: "Feature", properties: { id: "a", name: "道道1号", label: "道道1号 通行止め", kind: "regular", point: [140, 43.5] },
    geometry: { type: "LineString", coordinates: [[140, 43.5], [143, 43.5]] } };
  assert.equal(closuresInView([closure], view).length, 1);
  assert.equal(closuresInView([closure], { ...view, south: 43.6 }).length, 0);
});
