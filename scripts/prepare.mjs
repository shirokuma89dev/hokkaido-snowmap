import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { parseSegments } from "../src/hkd/parse.ts";

const [input, directory] = process.argv.slice(2);
if (!input) throw new Error("保存した JSON のパス、--all ディレクトリ、または --demo を指定してください");
const demo = input === "--demo";
const all = input === "--all";
if (all && !directory) throw new Error("全道10地域の保存先を指定してください");
const files = all
  ? Array.from({ length: 10 }, (_, i) => `${directory}/dspMlineZl16_${i + 1}.json`)
  : [demo ? "poc/pages/demo/data.json" : input];

const features = [];
for (const file of files) {
  const rows = JSON.parse(await readFile(file, "utf8"));
  for (const feature of parseSegments(rows)) features.push(feature);
}
const output = "public/data/hkd.json";
await mkdir("public/data", { recursive: true });
await writeFile(output + ".tmp", JSON.stringify({ demo, all, features }));
await rename(output + ".tmp", output);
console.log(`${features.length} 区間を ${output} に保存しました`);
