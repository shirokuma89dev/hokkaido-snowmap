import { readFile } from "node:fs/promises";
import { parseDispatch } from "../../src/sapporo/parse.mjs";

const { asOf, districts } = parseDispatch(await readFile(process.argv[2], "utf8"));
console.log("札幌市 新雪除雪の出動情報", asOf);
for (const { name, period, status, reason } of districts) {
  console.log([name, period, status, reason].join("\t"));
}
