import { test } from "node:test";
import assert from "node:assert/strict";
import { manualLifetime } from "../../src/hkd/manual.ts";

test("手動除雪は古い公式日時・不正時刻・未来日時で表示しない（合成）", () => {
  const time = "2026-12-20T01:00:00Z";
  const now = Date.parse(time);
  assert.equal(manualLifetime(time, null, now), 1800000);
  assert.equal(manualLifetime(time, "2026-12-20T00:30:00Z", now), 0);
  assert.equal(manualLifetime(time, null, now + 1800000), 0);
  assert.equal(manualLifetime(time, "invalid", now), 0);
  assert.equal(manualLifetime(time, null, now - 1), 0);
});
