import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";

// 外部の配信元には接続せず、実行環境ごとの標準 fetch の差を比べる。
test("公開処理と同じ fetch 設定で合成 JSON を取得する", async t => {
  const server = createServer((req, res) => {
    const { accept, "user-agent": agent, "accept-encoding": encoding } = req.headers;
    t.diagnostic(JSON.stringify({ node: process.version, platform: process.platform, accept, agent, encoding }));
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end("[]");
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const response = await fetch(`http://127.0.0.1:${server.address().port}/test.json`, {
    signal: AbortSignal.timeout(15000), redirect: "error",
  });
  assert.deepEqual(await response.json(), []);
});
