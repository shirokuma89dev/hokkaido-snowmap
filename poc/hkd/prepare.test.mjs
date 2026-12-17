import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

test("全10地域の合成入力を結合し、ファイル不足時は前回出力を保持する", async t => {
  const cwd = await mkdtemp(join(tmpdir(), "snowmap-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const script = fileURLToPath(new URL("../../scripts/prepare.mjs", import.meta.url));
  const build = () => execFileSync(process.execPath, [script, "--all", cwd], { cwd, stdio: "pipe" });
  const row = { colorClass: 0, gis_multiline: "LINESTRING(141 43,142 44)" };
  for (let i = 1; i <= 10; i++) {
    await writeFile(join(cwd, `dspMlineZl16_${i}.json`), JSON.stringify(i === 10 ? [] : [row]));
  }
  build();
  const output = join(cwd, "public/data/hkd.json");
  const saved = await readFile(output, "utf8");
  assert.equal(JSON.parse(saved).features.length, 9);
  await rm(join(cwd, "dspMlineZl16_10.json"));
  assert.throws(build);
  assert.equal(await readFile(output, "utf8"), saved);
});
