import { test } from "node:test";
import assert from "node:assert/strict";
import { snowDisplay, snowLifetime } from "../../src/hkd/manual.ts";

test("除雪実績は古い公式日時・不正時刻・未来日時で監視期限を迎える（合成）", () => {
  const time = "2026-12-20T01:00:00Z";
  const now = Date.parse(time);
  assert.equal(snowLifetime(time, null, now), 1800000);
  assert.equal(snowLifetime(time, "2026-12-20T00:30:00Z", now), 0);
  assert.equal(snowLifetime(time, null, now + 1800000), 0);
  assert.equal(snowLifetime(time, "invalid", now), 0);
  assert.equal(snowLifetime(time, null, now - 1), 0);
});

test("公式更新から30分で遅延、60分で非表示。取得し直しても延長しない（合成）", () => {
  const updated = "2026-12-20T01:00:00Z";
  const at = minutes => snowDisplay("2026-12-20T01:04:00Z", updated, Date.parse(updated) + minutes * 60000);
  assert.deepEqual(at(29), { state: "fresh", remaining: 60000 });
  assert.deepEqual(at(30), { state: "delayed", remaining: 1800000 });
  assert.equal(at(59).state, "delayed");
  assert.equal(at(60).state, "expired");
  assert.equal(snowDisplay(updated, "invalid", Date.parse(updated)).state, "expired");
});
