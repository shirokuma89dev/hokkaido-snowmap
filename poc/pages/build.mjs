import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";
import { parseSegments } from "../../src/hkd/parse.ts";
import { parseDispatch } from "../../src/sapporo/parse.mjs";
import { renderPage } from "./render.mjs";

const input = process.argv[2];
if (!input) throw new Error("入力ディレクトリまたは --demo を指定してください");
const demo = input === "--demo";
const directory = demo ? "poc/pages/demo" : input;
const rows = JSON.parse(await readFile(join(directory, "data.json"), "utf8"));
const city = await readFile(join(directory, "city.html"), "utf8");
const html = renderPage(parseSegments(rows), parseDispatch(city), demo);

await mkdir("dist", { recursive: true });
await writeFile("dist/index.html.tmp", html);
await rename("dist/index.html.tmp", "dist/index.html");
