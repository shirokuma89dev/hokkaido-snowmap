import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { gzipSync } from "node:zlib";
import { fetchGas } from "../../scripts/gas.mjs";

const code = readFileSync(new URL("../../deploy/gas/Code.gs", import.meta.url), "utf8");
const env = { GAS_URL: "https://script.google.com/macros/s/test/exec", GAS_TOKEN: "a".repeat(48) };

// GAS と ContentService の合成応答。外部通信は行わない。
function fixture(body) {
  const props = new Map([["TOKEN", env.GAS_TOKEN], ["MODE", "live"]]);
  let calls = 0;
  const post = runInNewContext(code + "\ndoPost", {
    PropertiesService: { getScriptProperties: () => ({
      getProperty: key => props.get(key) ?? null,
      setProperty: (key, value) => props.set(key, value),
    }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    ContentService: { createTextOutput: text => text },
    UrlFetchApp: { fetch() {
      calls++;
      return { getResponseCode: () => 200, getContentText: () => body };
    } },
    Utilities: {
      newBlob: text => text, gzip: text => ({ getBytes: () => gzipSync(text) }),
      base64Encode: bytes => bytes.toString("base64"),
    },
  });
  let response;
  const request = async (url, options) => {
    if (url === env.GAS_URL) {
      response = post({ postData: { contents: options.body } });
      return Response.redirect("https://script.googleusercontent.com/result", 302);
    }
    assert.equal(options.body, undefined);
    return new Response(response);
  };
  return { request, calls: () => calls };
}

test("合成データで認証、13ファイルの圧縮転送、連続取得の抑止を確認", async () => {
  const gas = fixture("[]");
  await assert.rejects(fetchGas({ ...env, GAS_TOKEN: "b".repeat(48) }, gas.request), /auth/);
  assert.equal(gas.calls(), 0);
  const { files } = await fetchGas(env, gas.request);
  assert.equal(Object.keys(files).length, 13);
  assert.equal(files["https://info-road.hdb.hkd.mlit.go.jp/snowplow/json/localRoad.json"], "[]");
  await assert.rejects(fetchGas(env, gas.request), /interval/);
  assert.equal(gas.calls(), 13);
});

test("HTTP 200 の拒否ページでも後続の取得と次回の通信を止める", async () => {
  const gas = fixture("<html>Request Rejected</html>");
  await assert.rejects(fetchGas(env, gas.request), /source HTTP 200/);
  await assert.rejects(fetchGas(env, gas.request), /disabled/);
  assert.equal(gas.calls(), 1);
});
