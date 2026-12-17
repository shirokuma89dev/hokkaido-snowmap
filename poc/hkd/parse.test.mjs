import test from "node:test";
import assert from "node:assert/strict";
import { parseSegments } from "./parse.mjs";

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
