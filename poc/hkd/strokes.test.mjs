import test from "node:test";
import assert from "node:assert/strict";
import { createExpression } from "@maplibre/maplibre-gl-style-spec";
import { centerLine } from "../../src/hkd/center.ts";
import { arrowOffset, snowBand, snowGap, snowOffset, snowWidth } from "../../src/hkd/strokes.ts";

const at = expression => {
  const parsed = createExpression(expression);
  assert.equal(parsed.result, "success");
  return zoom => parsed.value.evaluate({ zoom });
};
const offset = at(snowOffset);
const width = at(snowWidth);
const band = at(snowBand);

test("どのズームでも上下線のすき間が一定で、帯は線より外へ出る", () => {
  for (let z = 4; z <= 18; z += 0.25) {
    assert.ok(Math.abs(-2 * offset(z) - width(z) - snowGap) < 1e-9, `zoom ${z}`);
    assert.ok(band(z) - width(z) >= 5, `zoom ${z}`);
  }
});

test("合成した上下線を中心線に戻すと重なる", () => {
  // 東西の道路を、向きごとに左へ 0.00018 度ずらした線。
  const east = centerLine([[141, 43.00018], [141.05, 43.00018], [141.1, 43.00018]]);
  const west = centerLine([[141.1, 42.99982], [141.05, 42.99982], [141, 42.99982]]);
  for (const [, lat] of [...east, ...west]) assert.ok(Math.abs(lat - 43) < 1e-9);
  // 直角の角も、両側の辺から同じ距離だけ寄る。
  const corner = centerLine([[141, 43], [141.1, 43], [141.1, 43.1]])[1];
  assert.ok(Math.abs(corner[0] - 141.10018) < 1e-9 && Math.abs(corner[1] - 42.99982) < 1e-9);
  // 重複点があっても壊れない。
  assert.ok(centerLine([[141, 43], [141, 43], [141.1, 43]]).flat().every(Number.isFinite));
});

test("拡大時も矢印の中心が実績線の中心と一致する", () => {
  const arrow = at(arrowOffset);
  for (let z = 11; z <= 18; z += 0.25) {
    const [along, across] = arrow(z);
    assert.equal(along, 0);
    assert.equal(Math.abs(across - offset(z)), 0);
  }
});
