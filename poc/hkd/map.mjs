import { readFile } from "node:fs/promises";
import { parseSegments } from "./parse.mjs";
import { renderPage } from "../pages/render.mjs";

const rows = JSON.parse(await readFile(process.argv[2], "utf8"));
console.log(renderPage(parseSegments(rows)));
