import test from "node:test";
import assert from "node:assert/strict";
import { exactZoom, smooth } from "../../src/smooth.ts";

const road = line => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: line } });
// 合成した折れ線。
const bent = road([[141, 43], [141.1, 43], [141.1, 43.1]]);

test("角を丸め、両端と元の区間は動かさない", () => {
  const [{ geometry: { coordinates } }] = smooth([bent], 10);
  assert.deepEqual(coordinates[0], [141, 43]);
  assert.deepEqual(coordinates.at(-1), [141.1, 43.1]);
  const turns = coordinates.slice(1, -1).map((p, i) => {
    const [a, b] = [coordinates[i], coordinates[i + 2]];
    const turn = Math.atan2(b[1] - p[1], b[0] - p[0]) - Math.atan2(p[1] - a[1], p[0] - a[0]);
    return Math.abs(turn);
  });
  assert.ok(Math.max(...turns) < Math.PI / 6);
  assert.equal(bent.geometry.coordinates.length, 3);
});

test("拡大時は公式の形のまま、長さのない線でも壊れない", () => {
  assert.deepEqual(smooth([bent], exactZoom)[0], bent);
  const [{ geometry }] = smooth([road([[141, 43], [141, 43]])], 10);
  assert.deepEqual(geometry.coordinates, [[141, 43], [141, 43]]);
});

test("端が一致する線だけをつなぐ", () => {
  const parts = [[[141, 43], [141.1, 43]], [[141.1, 43], [141.2, 43]], [[141.3, 43], [141.4, 43]]];
  const feature = { type: "Feature", properties: {}, geometry: { type: "MultiLineString", coordinates: parts } };
  assert.deepEqual(smooth([feature], exactZoom)[0].geometry.coordinates,
    [[[141, 43], [141.1, 43], [141.2, 43]], [[141.3, 43], [141.4, 43]]]);
  assert.equal(parts[0].length, 2);
});
