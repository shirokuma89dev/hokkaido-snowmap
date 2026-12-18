import test from "node:test";
import assert from "node:assert/strict";
import { parseSegments, parseUpdatedAt } from "../../src/hkd/parse.ts";

// 合成データ
const row = { colorClass: 3, gis_multiline: "LINESTRING(141 43,141.1 43.1)" };

test("経度・緯度の順と公式凡例を保持する", () => {
  const [feature] = parseSegments([row]);
  assert.deepEqual(feature.geometry.coordinates, [[141, 43], [141.1, 43.1]]);
  assert.equal(feature.properties.label, "6〜9時間");
});

test("複数の線をつなげない", () => {
  const gis_multiline = "MULTILINESTRING((141 43,142 43),(143 44,144 44))";
  const [feature] = parseSegments([{ ...row, gis_multiline }]);
  assert.equal(feature.geometry.type, "MultiLineString");
  assert.equal(feature.geometry.coordinates.length, 2);
});

test("空配列と不正な入力を区別する", () => {
  assert.deepEqual(parseSegments([]), []);
  assert.throws(() => parseSegments(null));
  assert.throws(() => parseSegments([{ ...row, colorClass: 4 }]));
  for (const gis_multiline of [null, "LINESTRING(141 43)", "LINESTRING(43 141,44 142)"]) {
    assert.throws(() => parseSegments([{ ...row, gis_multiline }]));
  }
});

test("合成データの全区分を描画用の属性に変換する", () => {
  const features = parseSegments([0, 1, 2, 3].map(colorClass => ({ ...row, colorClass })));
  assert.deepEqual(features.map(f => f.properties.label),
    ["除雪作業中（直近15分）", "3時間以内", "3〜6時間", "6〜9時間"]);
  for (const feature of features) assert.match(feature.properties.color, /^#[0-9a-f]{6}$/i);
  assert.throws(() => parseSegments([{ ...row, gis_multiline: [row.gis_multiline] }]));
});

test("公式地図のページから更新日時を日本時間として読む", () => {
  // 2026-12-19 に取得したページの該当行
  assert.equal(parseUpdatedAt('<p id="sysUpdateTime">更新日時：2026/12/19 | 00:10</p>'), "2026-12-18T15:10:00.000Z");
  // 合成データ
  assert.equal(parseUpdatedAt("<p>更新日時：</p>"), null);
  assert.equal(parseUpdatedAt("<html>Request Rejected</html>"), null);
});
