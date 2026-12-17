import test from "node:test";
import assert from "node:assert/strict";
import { parseDispatch } from "./parse.mjs";

// 合成データ
const html = `<p class="align-right">2026年1月2日3時00分現在</p>
<section class="area josetsu">
<div class="area_ttl"><h4>例区 東地区（山側）</h4></div>
<dt>作業状況 (1日18時～現在）</dt><dd><span class="jst03"></span></dd>
<dt>作業実施理由</dt><dd>降雪</dd>
<dt><span class="jst03"></span></dt><dd>作業中</dd>
</section>`;

test("地区の補足、対象期間、公式凡例と理由を保持する", () => {
  assert.deepEqual(parseDispatch(html), {
    asOf: "2026年1月2日3時00分現在",
    districts: [{ name: "例区 東地区（山側）", period: "(1日18時～現在）",
      code: "jst03", status: "作業中", reason: "降雪" }],
  });
});

test("欠測や凡例にないコードを正常扱いしない", () => {
  for (const field of ["align-right", "area_ttl", "作業状況", "作業実施理由", "jst03"]) {
    assert.throws(() => parseDispatch(html.replace(field, "unknown")));
  }
});
