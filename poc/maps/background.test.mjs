import { test } from "node:test";
import assert from "node:assert/strict";
import { simplifyBackground } from "../../src/places/background.ts";

// 合成スタイル。海上で背景の濃さを切り替え、地名も同じ範囲に限定する。
test("道内の沿岸・離島を残し、周辺の地名と境界線を抑える", () => {
  const style = { sources: {}, layers: [
    { id: "border", type: "line", "source-layer": "boundary" },
    { id: "road", type: "line", "source-layer": "transportation" },
    { id: "town", type: "symbol", layout: { "text-field": ["get", "name"] }, filter: ["has", "name"] },
  ] };
  simplifyBackground(style, "#abc", "#123");
  const [border, road, mask, town] = style.layers;
  assert.equal(mask.id, "surroundings");
  assert.equal(town.id, "town");
  assert.equal(border.layout.visibility, "none");
  assert.equal(road.layout, undefined);
  assert.deepEqual(town.filter[1], ["has", "name"]);
  const [outer, focus] = style.sources.surroundings.data.geometry.coordinates;
  assert.deepEqual(focus, [...town.filter[2][1].coordinates[0]].reverse());
  function inside(x, y, ring = focus) {
    let crossings = 0;
    for (let i = 1; i < ring.length; i++) {
      const [a, b] = ring[i - 1], [c, d] = ring[i];
      if ((b > y) !== (d > y) && x < a + (c - a) * (y - b) / (d - b)) crossings++;
    }
    return crossings % 2 === 1;
  }
  for (const p of [[143.16, 42], [145.347, 43.566], [145.817, 43.386], [141, 45.45], [140.72, 41.77]]) {
    assert.ok(inside(...p), String(p));
  }
  for (const p of [[140.91, 41.55], [140.74, 40.82], [142.74, 46.95]]) assert.ok(!inside(...p));
  // 旧マスクの西端・南端をまたいでも背景の濃さを変えない。
  for (const p of [[119, 42], [121, 42], [135, 29], [135, 31], [179.99, 60], [-179.99, 60]]) {
    assert.ok(inside(...p, outer) && !inside(...p), String(p));
  }
  const names = style.sources.islands.data.features;
  assert.deepEqual(names.slice(0, 4).map(f => f.properties.name), ["国後島", "択捉島", "色丹島", "歯舞群島"]);
  for (const f of names) assert.ok(!inside(...f.geometry.coordinates));
});
