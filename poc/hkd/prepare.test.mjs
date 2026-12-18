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

test("開発局の取得失敗時は前回分を残し、札幌市だけ更新する（合成データ）", async t => {
  const cwd = await mkdtemp(join(tmpdir(), "snowmap-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const script = fileURLToPath(new URL("../../scripts/prepare.mjs", import.meta.url));
  const city = await readFile(new URL("../pages/demo/city.html", import.meta.url), "utf8");
  await writeFile(join(cwd, "input.json"), "[]");
  execFileSync(process.execPath, [script, "input.json"], { cwd });
  await writeFile(join(cwd, "mock.mjs"), `
    globalThis.fetch = async url => url.includes("city.sapporo.jp")
      ? new Response(${JSON.stringify(city)}) : new Response(null, { status: 503 });
  `);
  assert.throws(() => execFileSync(process.execPath, ["--import", "./mock.mjs", script, "--fetch"], { cwd, stdio: "pipe" }));
  const roads = JSON.parse(await readFile(join(cwd, "public/data/hkd.json"), "utf8"));
  assert.equal(roads.failed, true);
  assert.equal(roads.fetchedAt, null);
  assert.deepEqual(roads.features, []);
  const updated = JSON.parse(await readFile(join(cwd, "public/data/sapporo.json"), "utf8"));
  assert.equal(updated.districts.length, 1);
  assert.ok(Date.parse(updated.fetchedAt));
});

test("公開取得を拒否されたら後続の取得を行わず、照会番号だけをエラーに残す", async t => {
  const cwd = await mkdtemp(join(tmpdir(), "snowmap-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const script = fileURLToPath(new URL("../../scripts/prepare.mjs", import.meta.url));
  await writeFile(join(cwd, "reject.mjs"), `
    globalThis.fetch = async () => {
      console.log("called");
      return new Response("<html>Request Rejected. Your support ID is: 123456 private-body</html>");
    };
  `);
  assert.throws(() => execFileSync(process.execPath, ["--import", "./reject.mjs", script, "--public"], { cwd, stdio: "pipe" }), error => {
    assert.equal(error.stdout.toString().trim(), "called");
    assert.match(error.stderr.toString(), /取得拒否.*Support ID 123456/);
    assert.doesNotMatch(error.stderr.toString(), /private-body/);
    return true;
  });
});

test("10分以内のpushでは公開中の規制情報と時刻をそのまま使う（合成）", async t => {
  const cwd = await mkdtemp(join(tmpdir(), "roadinfo-"));
  t.after(() => rm(cwd, { recursive: true, force: true }));
  const { mkdir } = await import("node:fs/promises");
  await mkdir(join(cwd, "public/data"), { recursive: true });
  const file = join(cwd, "public/data/closures.json");
  await writeFile(file, "{}");
  const script = new URL("../../scripts/roadinfo.mjs", import.meta.url);
  const data = { demo: false, fetchedAt: new Date().toISOString(), features: [], unmapped: [] };
  execFileSync(process.execPath, ["--input-type=module", "-e", `
    globalThis.fetch = async url => {
      if (!url.startsWith("https://hokkaido-snowmap.shirokuma89.dev/")) throw new Error("unexpected request");
      return Response.json(${JSON.stringify(data)});
    };
    await import("${script}");
  `], { cwd, env: { ...process.env, GITHUB_ACTIONS: "true", GITHUB_EVENT_NAME: "push" } });
  assert.deepEqual(JSON.parse(await readFile(file)), data);
});
