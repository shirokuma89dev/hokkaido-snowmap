// 一時ディレクトリに @electric-sql/pglite を入れ、このファイルと snow.sql をコピーして実行。
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
const sql = readFileSync(new URL("snow.sql",import.meta.url),"utf8");
await db.exec(`
create schema net;
create schema cron;
create role anon;
create role authenticated;
create table net._http_response(id bigint, status_code int, content text, created timestamptz,headers jsonb);
create table cron.job(jobid bigint,jobname text,enabled boolean);
insert into cron.job values (1,'snow-fetch',true),(2,'snow-publish',true);
create function cron.alter_job(bigint,active boolean) returns void language sql as 'update cron.job set enabled=$2 where jobid=$1';
create function net.http_get(url text,timeout_milliseconds int) returns bigint language sql as 'select 1::bigint';
`);
await db.exec(sql.slice(sql.indexOf("create schema snow"),sql.indexOf("select cron.schedule")));
async function batch(payload, status = 200, headers = {}) {
  await db.exec(`insert into snow.batch select n,n,now() from generate_series(0,10) n;
    insert into net._http_response select n,200,case when n=0 then '更新日時：2026/12/21 | 03:50' else '[]' end,now(),'{}' from generate_series(0,10) n;`);
  await db.query(`update net._http_response set content=$1,status_code=$2,headers=$3 where id=7`, [payload, status, JSON.stringify(headers)]);
  await db.exec("select snow.finish_batch()");
}
const value = async sql => (await db.query("select (select " + sql + ") as value")).rows[0].value;
const missing = { colorClass: 0, gis_multiline: null };
const good = { colorClass: 1, gis_multiline: "LINESTRING(141 43,142 44)" };
await batch(JSON.stringify([good, missing]));
assert.deepEqual(await value("segments from public.snow_latest"), [good]);
const first = await value("fetched_at::text from public.snow_latest");

// 失敗時は公開データと時刻を維持し、処理待ちの行だけを解放する。
for (const bad of ["[", "{}", JSON.stringify([missing]), JSON.stringify([{ ...good, colorClass: 9 }])]) {
  await batch(bad);
  assert.equal(await value("count(*)::int from snow.batch"), 0);
  assert.deepEqual(await value("segments from public.snow_latest"), [good]);
  assert.equal(await value("fetched_at::text from public.snow_latest"), first);
}
await batch(null, null);
assert.ok(await value("resume_at <= now() from snow.retry"));
await batch("[]");
assert.deepEqual(await value("segments from public.snow_latest"), []);
assert.equal(await value("count(*)::int from snow.retry"), 0);

// 5xx は連続するほど間隔を延ばす。429 では提供元が指定した待機時間を優先する。
for (const minutes of [10, 20, 50]) {
  await batch("<html>busy</html>", 503);
  assert.ok(await value(`resume_at > now() + interval '${minutes - 1} min' from snow.retry`));
}
await batch("busy", 429, { "retry-after": "3600" });
await db.exec("select snow.start_batch()");
assert.equal(await value("count(*)::int from snow.batch"), 0);
assert.ok(await value("resume_at > now() + interval '59 min' from snow.retry"));
assert.ok(await value("bool_and(enabled) from cron.job"));
await batch("Request Rejected", 403);
assert.equal(await value("bool_or(enabled) from cron.job"), false);
await db.close();
console.log("OK");
