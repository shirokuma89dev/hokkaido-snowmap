import test from "node:test";
import assert from "node:assert/strict";
import { parseSegments } from "../../src/hkd/parse.ts";
import { renderPage } from "./render.mjs";

test("合成データの地図と地区一覧を静的 HTML にまとめる", () => {
  const features = parseSegments([{ colorClass: 1, gis_multiline: "LINESTRING(141 43,142 44)" }]);
  const districts = [{ name: "例区", period: "期間", status: "検討中", reason: "<script>例</script>" }];
  const html = renderPage(features, { asOf: "例", districts }, true);
  assert.match(html, /デモ（合成データ）/);
  assert.match(html, /3時間以内 1件/);
  assert.match(html, /例区.*検討中.*&lt;script&gt;例/);
  assert.ok(html.includes(JSON.stringify(features)));
});
