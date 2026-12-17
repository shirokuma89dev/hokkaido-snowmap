import { gzipSync, gunzipSync } from "node:zlib";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const pack = process.argv[2] === "--pack";
const file = "snapshot.json.gz";
const data = pack ? {} : JSON.parse(gunzipSync(await readFile(file)).toString());
await mkdir("public/data", { recursive: true });
for (const key of ["hkd", "closures"]) {
  const path = "public/data/" + key + ".json";
  if (pack) data[key] = JSON.parse(await readFile(path));
  const value = data[key];
  if (value.demo !== false || value.failed || !Number.isFinite(Date.parse(value.fetchedAt)) ||
      !Array.isArray(value.features) || (key === "hkd" && !value.all) ||
      (key === "closures" && !Array.isArray(value.unmapped))) {
    throw new Error(key + " の検証に失敗");
  }
  console.log(key, value.fetchedAt, value.features.length);
  if (process.argv[2] === "--paused") value.paused = true;
  if (!pack) await writeFile(path, JSON.stringify(value));
}
if (pack) await writeFile(file, gzipSync(JSON.stringify(data)));
