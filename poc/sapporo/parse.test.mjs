import { readFile } from "node:fs/promises";
import test from "node:test";
import assert from "node:assert/strict";
import { parseDispatch } from "../../src/sapporo/parse.mjs";

const html = await readFile(new URL("../pages/demo/city.html", import.meta.url), "utf8");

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
