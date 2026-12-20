import { test } from "node:test";
import assert from "node:assert/strict";
import worker from "../../deploy/cloudflare/worker.js";

test("除雪配信はクエリにかかわらず1つのキャッシュを使い、失敗は保存しない（合成）", async t => {
  const cache = new Map();
  const previous = globalThis.caches;
  globalThis.caches = { default: {
    match: key => cache.get(key)?.clone(),
    put: (key, value) => cache.set(key, value),
  } };
  t.after(() => { if (previous) globalThis.caches = previous; else delete globalThis.caches; });
  const upstream = t.mock.method(globalThis, "fetch", async () => Response.json([]));
  const get = path => worker.fetch(new Request("https://example.org/" + path), {}, { waitUntil() {} });
  assert.equal((await get("other")).status, 404);
  const first = await get("snow.json");
  assert.equal(first.headers.get("X-Snow-Cache"), "MISS");
  assert.equal((await get("snow.json?test")).headers.get("X-Snow-Cache"), "HIT");
  assert.equal(upstream.mock.callCount(), 1);
  cache.clear();
  upstream.mock.mockImplementation(async () => new Response("wrong format"));
  assert.equal((await get("snow.json")).status, 503);
  assert.equal(cache.size, 0);
});
