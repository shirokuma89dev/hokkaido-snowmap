import test from "node:test";
import assert from "node:assert/strict";

test("除雪の監視は時刻のみを取得し、30分経過で失敗する（合成）", async t => {
  const fetched_at = "2026-12-21T02:04:00.000Z";
  const heading = "更新日時：2026/12/21 | 11:00";
  t.mock.method(globalThis, "fetch", async url => {
    assert.equal(new URL(url).searchParams.get("select"), "fetched_at,heading");
    return Response.json([{ fetched_at, heading }]);
  });
  const clock = t.mock.method(Date, "now", () => Date.parse("2026-12-21T02:29:59Z"));
  await import("../../scripts/check-snow.mjs?fresh");
  clock.mock.mockImplementation(() => Date.parse("2026-12-21T02:30:00Z"));
  await assert.rejects(import("../../scripts/check-snow.mjs?stale"), /30分以上停止/);
});
