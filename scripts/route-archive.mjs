import { readFile, writeFile, mkdir } from "node:fs/promises";
import { gzipSync, gunzipSync } from "node:zlib";

const dir = "public/data/routes";
const archive = "assets/routes.json.gz";
const file = key => {
  if (!/^(国道|道道)[1-9]\d{0,3}号$/.test(key)) throw new Error("路線番号が不正です");
  return dir + "/" + key + ".json";
};

if (process.argv[2] === "--pack") {
  const index = JSON.parse(await readFile(dir + "/index.json"));
  const roads = {};
  for (const key of Object.keys(index)) roads[key] = JSON.parse(await readFile(file(key)));
  await writeFile(archive, gzipSync(JSON.stringify({ index, roads }), { level: 9 }));
} else {
  const { index, roads } = JSON.parse(gunzipSync(await readFile(archive)).toString());
  await mkdir(dir, { recursive: true });
  for (const key of Object.keys(index)) {
    if (!roads[key]?.length) throw new Error(key);
    await writeFile(file(key), JSON.stringify(roads[key]));
  }
  await writeFile(dir + "/index.json", JSON.stringify(index));
}
