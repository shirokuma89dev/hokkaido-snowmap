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
create sequence net.requests start 100;
create function net.http_get(url text,timeout_milliseconds int) returns bigint language sql as $$select nextval('net.requests')$$;
`);
await db.exec(sql.slice(sql.indexOf("create schema snow"),sql.indexOf("select cron.schedule")));
// PGliteは単一接続なので、取得側がロック解放を待つ定義かを確認する。
assert.match((await db.query("select prosrc from pg_proc where oid='snow.start_batch()'::regprocedure")).rows[0].prosrc,
  /perform pg_advisory_xact_lock\(741210\)/);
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
// 合成応答で毎分ジョブを進める。最初の2回は時刻と地域7だけ再取得。
async function resume() {
  await db.exec("update snow.retry set resume_at=now(); select snow.finish_batch()");
}
async function respond(status, time = "03:50") {
  await db.query(`insert into net._http_response
    select request_id,case when region=7 then $1::int else 200 end,
      case when region=0 then '更新日時：2026/12/21 | '||$2 else '[]' end,now(),'{}'
    from snow.batch where request_id not in (select id from net._http_response)`, [status,time]);
  await db.exec("select snow.finish_batch()");
}
await db.exec("begin");
await batch(null, null);
for (const minutes of [1, 1, 10, 20, 60]) {
  assert.ok(await value(`resume_at=date_trunc('minute',now())+interval '${minutes} minutes' from snow.retry`));
  assert.equal(await value("fetched_at::text from public.snow_latest"), first);
  await db.exec("update snow.batch set started=now()");
  await resume();
  assert.equal(await value("count(*)::int from snow.batch where request_id>=100"), minutes===1 ? 2 : 11);
  await respond(minutes===60 ? 200 : 503);
}
assert.deepEqual(await value("segments from public.snow_latest"), []);
assert.equal(await value("count(*)::int from snow.retry"), 0);

// 公式時刻が進んだら、成功済み地域も含めて全件取得。
await batch("busy", 503);
await resume();
await respond(200,"04:00");
assert.equal(await value("count(*)::int from snow.batch"), 11);
assert.equal(await value("count(*)::int from net._http_response"), 0);
await respond(200,"04:00");
assert.equal(await value("heading from public.snow_latest"), "更新日時：2026/12/21 | 04:00");

await batch("busy", 429, { "retry-after": "3600" });
await db.exec("select snow.start_batch()");
assert.equal(await value("count(*)::int from snow.batch"), 0);
assert.ok(await value("resume_at > now() + interval '59 min' from snow.retry"));
assert.ok(await value("bool_and(enabled) from cron.job"));
await resume();
await respond(403);
assert.equal(await value("bool_or(enabled) from cron.job"), false);
await db.exec("commit");
await db.close();
console.log("OK");
