import assert from "node:assert/strict";
import test from "node:test";
import { matchClosures, prepareClosures, roadNames, unlocated } from "../../src/hkd/closures.mjs";

// 合成データ
const geometry = { type: "LineString", coordinates: [[141, 43], [142, 43]] };
const row = {
  kisei_jishi_jyokyo: "1", kisei_naiyo_cd: "01", kisei_naiyo_shosai_cd: "002",
  same_tukokisei_info_id: "abc", geo_json: JSON.stringify({ geometry }),
};

test("公式の冬期区分と形状が一致したときだけ冬期扱いにする", () => {
  const names = roadNames('<td id="tukoKiseiDetailabc"><td class="smt_ud2 ">道道1号</td>');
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
