import { latestUrl, apikey } from "../deploy/supabase/latest.js";
import { parseUpdatedAt } from "../src/hkd/parse.ts";
import { snowLifetime } from "../src/hkd/manual.ts";

// 全道の座標を転送せず、地図と同じ期限で更新停止を検知する。
const response = await fetch(latestUrl + "?select=fetched_at,heading", {
  headers: { apikey }, signal: AbortSignal.timeout(15000), redirect: "error",
});
if (!response.ok) throw new Error("除雪の更新確認に失敗 HTTP " + response.status);
const [row] = await response.json();
const updated = parseUpdatedAt(row?.heading ?? "");
if (!updated || !snowLifetime(row.fetched_at, updated, Date.now())) {
  throw new Error("除雪の更新が30分以上停止、または日時が不正です。公式更新 " + updated + " / 取得 " + row?.fetched_at);
}
console.log("除雪の公式更新", updated, "取得", row.fetched_at);
