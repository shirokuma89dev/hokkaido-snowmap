import { readFile, writeFile } from "node:fs/promises";
import { liveClosures } from "../src/hkd/closures.mjs";

const file = "public/data/closures.json";
const previous = JSON.parse(await readFile(file, "utf8"));
const fetchedAt = new Date().toISOString();
const data = await liveClosures(previous.features, async url => {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000), redirect: "error" });
  if (!response.ok) throw new Error("道路情報 HTTP " + response.status);
  const text = await response.text();
  if (/Request Rejected/i.test(text)) throw new Error("道路情報 取得拒否");
  if (url.endsWith(".json") && !text.trimStart().startsWith("[")) throw new Error("道路情報 JSON形式不正");
  return text;
});
console.log("通行止め", fetchedAt, data.features.length, "線形なし", data.unmapped.length);
await writeFile(file, JSON.stringify({ ...data, fetchedAt, demo: false }));
