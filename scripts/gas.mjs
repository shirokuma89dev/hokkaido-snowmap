import { gunzipSync } from "node:zlib";

export async function fetchGas({ GAS_URL: url, GAS_TOKEN: token }, request = fetch) {
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url) || !(token?.length >= 32)) {
    throw new Error("GAS の URL または TOKEN が未設定・不正です");
  }
  const signal = AbortSignal.timeout(240000);
  // ContentService の転送先には認証用の本文を送らない。
  const post = await request(url, { method: "POST", body: token, redirect: "manual", signal });
  const location = post.headers.get("location");
  if (![302, 303].includes(post.status) || !location?.startsWith("https://script.googleusercontent.com/")) {
    throw new Error("GAS のデプロイ設定を確認してください");
  }
  const response = await request(location, { redirect: "error", signal });
  if (!response.ok) throw new Error("GAS 応答エラー");
  const { gzip, fetchedAt, error, status } = await response.json();
  if (error === "source" && Number.isInteger(status)) {
    const reason = status === 200 ? "配列形式のJSONではありません" : "HTTPエラー";
    throw new Error(`GAS 取得失敗: source HTTP ${status} ${reason}`);
  }
  if (error || !gzip) throw new Error("GAS 取得失敗: " + error);
  const age = Date.now() - Date.parse(fetchedAt);
  if (!(age >= -60000 && age < 900000)) throw new Error("GAS 取得時刻が不正です");
  const files = JSON.parse(gunzipSync(Buffer.from(gzip, "base64"), { maxOutputLength: 64 * 1024 ** 2 }));
  return { fetchedAt, files };
}
