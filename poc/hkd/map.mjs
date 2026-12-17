import { readFile } from "node:fs/promises";
import { parseSegments } from "../../src/hkd/parse.ts";
import { renderPage } from "../pages/render.mjs";

const rows = JSON.parse(await readFile(process.argv[2], "utf8"));
console.log(renderPage(parseSegments(rows)));
