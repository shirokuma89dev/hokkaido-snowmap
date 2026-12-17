import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { parseSegments } from "../src/hkd/parse.ts";

const input = process.argv[2];
if (!input) throw new Error("保存した JSON のパスまたは --demo を指定してください");
const demo = input === "--demo";
const rows = JSON.parse(await readFile(demo ? "poc/pages/demo/data.json" : input, "utf8"));
const features = parseSegments(rows);
const output = "public/data/hkd.json";
await mkdir("public/data", { recursive: true });
await writeFile(output + ".tmp", JSON.stringify({ demo, features }));
await rename(output + ".tmp", output);
console.log(`${features.length} 区間を ${output} に保存しました`);
