import { test } from "node:test";
import assert from "node:assert/strict";
import { parseLatest } from "../../src/hkd/live.ts";

const row = {
  fetched_at: "2026-12-20T14:54:00.12793+00:00",
  heading: "更新日時：2026/12/20 | 23:50",
  segments: [{ colorClass: 0, gis_multiline: "LINESTRING(141 43,142 44)" }],
};

test("全道の公式更新日時と実際の取得時刻を分ける（合成）", () => {
  const data = parseLatest([row]);
  assert.equal(data.updatedAt, "2026-12-20T14:50:00.000Z");
  assert.equal(data.fetchedAt, "2026-12-20T14:54:00.127Z");
  assert.equal(data.features[0].properties.colorClass, 0);
  assert.deepEqual(parseLatest([{ ...row, segments: [] }]).features, []);
});

test("全道の集約前や不正な応答を実績なしとして扱わない（合成）", () => {
  for (const value of [[], [row,row], [{...row, heading:null}], [{...row, fetched_at:"?"}],
    [{...row, segments:[{...row.segments[0], colorClass:9}]}]]) {
    assert.throws(() => parseLatest(value));
  }
});
