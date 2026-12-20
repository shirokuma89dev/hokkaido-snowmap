import { readFile, writeFile } from "node:fs/promises";
import { liveClosures } from "../src/hkd/closures.mjs";

const file = "public/data/closures.json";
// 直前の公開に含まれる新規路線もメッシュ選択に使う。短時間の再デプロイでは取得時刻を進めない。
let previous;
if (process.env.GITHUB_ACTIONS === "true") {
  const response = await fetch("https://hokkaido-snowmap.shirokuma89.dev/data/closures.json?run=" + process.env.GITHUB_RUN_ID,
    { signal: AbortSignal.timeout(15000), redirect: "error" });
  if (!response.ok) throw new Error("前回の規制情報を確認できません");
  const last = await response.json();
  if (last.demo !== false || last.failed || !Array.isArray(last.features) || !Number.isFinite(Date.parse(last.fetchedAt))) {
    throw new Error("前回の規制情報が不正です");
  }
  previous = last;
  const wait = Date.parse(last.fetchedAt) + 600000 - Date.now();
  if (wait > 300000 || (wait > 0 && process.env.GITHUB_EVENT_NAME === "push")) {
    console.log("前回の通行止めを維持", last.fetchedAt);
    await writeFile(file, JSON.stringify(last));
    process.exit(0);
  }
  if (wait > 0) await new Promise(done => setTimeout(done, wait));
} else {
  previous = JSON.parse(await readFile(file, "utf8"));
}
const fetchedAt = new Date().toISOString();
const data = await liveClosures(previous.features, async url => {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000), redirect: "error" });
  if (!response.ok) throw new Error("道路情報 HTTP " + response.status);
  const text = await response.text();
  if (/Request Rejected/i.test(text)) throw new Error("道路情報 取得拒否");
  if (url.endsWith(".json") && !text.trimStart().startsWith("[")) throw new Error("道路情報 JSON形式不正");
  return text;
}, previous.winterCheckedAt);
console.log("通行止め", fetchedAt, data.features.length, "線形なし", data.unmapped.length);
await writeFile(file, JSON.stringify({ ...data, fetchedAt, demo: false }));
