import { fetchGas } from "./gas.mjs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { prepareClosures } from "../src/hkd/closures.mjs";
import { parseSegments, parseUpdatedAt } from "../src/hkd/parse.ts";
import { parseDispatch } from "../src/sapporo/parse.mjs";

const [input, directory] = process.argv.slice(2);
const demo = input === "--demo";
const gas = input === "--gas" ? await fetchGas(process.env) : null;
const publish = input === "--public" || Boolean(gas);
const live = publish || input === "--fetch" || input === "--closures";
const all = live || input === "--all";
const singleFile = demo ? "poc/pages/demo/data.json" : input;
if (!input || (input === "--all" && !directory)) {
  throw new Error("JSON のパス、--all ディレクトリ、--fetch、--city HTML または --demo を指定してください");
}

async function download(url) {
  if (gas && new URL(url).hostname === "info-road.hdb.hkd.mlit.go.jp") {
    const body = gas.files[url];
    if (typeof body !== "string") throw new Error("GAS の取得データが不足しています");
    return body;
  }
  const response = await fetch(url, { signal: AbortSignal.timeout(15000), redirect: "error" });
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${url}`);
  const body = await response.text();
  if (/Request Rejected/i.test(body) || (url.endsWith(".json") && body.trimStart().startsWith("<"))) {
    // エラーページの本文は公開ログへ出さず、提供元への照会に必要な番号だけ残す。
    const support = body.match(/support ID is:\s*(\d+)/i)?.[1];
    const reason = /Request Rejected/i.test(body) ? "取得拒否" : "HTML応答";
    throw new Error(`${reason}: ${url} HTTP ${response.status} Support ID ${support ?? "なし"}`);
  }
  return body;
}

async function prepareRoads() {
  const features = [];
  for (let region = 1; region <= (all ? 10 : 1); region++) {
    const file = `dspMlineZl16_${region}.json`;
    const text = live
      ? await download(`https://info-road.hdb.hkd.mlit.go.jp/snowplow/json/${file}`)
      : await readFile(all ? `${directory}/${file}` : singleFile, "utf8");
    for (const feature of parseSegments(JSON.parse(text))) features.push(feature);
  }
  // 公式の更新日時はページにだけ書かれている。読めなくても実績は使うが、拒否されたら後続の取得を止める。
  const updatedAt = live ? await download("https://info-road.hdb.hkd.mlit.go.jp/snowplow/pc/view_01.html").then(parseUpdatedAt, error => {
    if (String(error.message).startsWith("取得拒否")) throw error;
    return null;
  }) : null;
  return { all, features, updatedAt };
}

async function prepareCity() {
  const html = live
    ? await download("https://www4.city.sapporo.jp/cgi-bin/kensetsu/yuki/jyosetsu.cgi")
    : await readFile(demo ? "poc/pages/demo/city.html" : directory, "utf8");
  return parseDispatch(html);
}

await mkdir("public/data", { recursive: true });
async function save(source, prepare) {
  const path = `public/data/${source}.json`;
  let data;
  try {
    data = { ...await prepare(), demo, fetchedAt: live ? gas?.fetchedAt ?? new Date().toISOString() : null };
  } catch (error) {
    if (!live || publish) throw error;
    console.error(source, error);
    process.exitCode = 1;
    // 片方の取得失敗でも、もう片方の更新を続ける。
    let saved;
    try {
      saved = JSON.parse(await readFile(path, "utf8"));
    } catch (readError) {
      if (readError.code !== "ENOENT") throw readError;
    }
    data = { ...(saved?.demo === false ? saved : {}), failed: true };
  }
  await writeFile(path + ".tmp", JSON.stringify(data));
  await rename(path + ".tmp", path);
}

if (input !== "--city" && input !== "--closures") await save("hkd", prepareRoads);
if (demo || input === "--fetch" || input === "--city") await save("sapporo", prepareCity);
if (live) await save("closures", async () => {
  const data = await prepareClosures(download);
  if (publish && !data.unmapped) throw new Error("規制情報の照合に失敗したため公開を中止します");
  return data;
});
if (demo) await save("closures", () => ({ features: [], missing: 0 }));
