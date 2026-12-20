-- 新規プロジェクト用。時刻はUTC。既存環境では再実行しない。
create extension if not exists pg_net;
create extension if not exists pg_cron;
create schema snow;
revoke all on schema snow from public, anon, authenticated;
create table snow.batch(region int primary key, request_id bigint, started timestamptz);
alter table snow.batch enable row level security;

create table public.snow_latest(
  id int primary key check(id=1),
  fetched_at timestamptz not null,
  heading text,
  segments jsonb not null
);
alter table public.snow_latest enable row level security;
revoke all on public.snow_latest from anon, authenticated;
grant select on public.snow_latest to anon;
create policy read_latest on public.snow_latest for select to anon using(true);

create function snow.start_batch() returns void language plpgsql set search_path='' as $$
begin
  if not pg_try_advisory_xact_lock(741210) or exists(select from snow.batch) then return; end if;
  insert into snow.batch
  select n, net.http_get(
    url := 'https://info-road.hdb.hkd.mlit.go.jp/snowplow/' ||
      case when n=0 then 'pc/view_01.html' else 'json/dspMlineZl16_'||n||'.json' end,
    timeout_milliseconds := 20000
  ), now() from generate_series(0,10) n;
end $$;

-- 拒否や形式変更では未完了のバッチを残し、後続の取得を抑止する。
create function snow.finish_batch() returns void language plpgsql set search_path='' as $$
declare
  b record;
  rows_json jsonb := '[]';
  stamp text;
  fetched timestamptz;
  n int := 0;
begin
  if not pg_try_advisory_xact_lock(741210) or not exists(select from snow.batch) then return; end if;
  -- HTTP応答の保存期限が切れても自動再開させない。
  if exists (
    select from snow.batch q join net._http_response r on r.id=q.request_id
    where r.status_code in (401,403,429) or r.content ilike '%Request Rejected%'
       or (q.region>0 and ltrim(r.content) like '<%')
  ) then
    perform cron.alter_job(jobid, active := false) from cron.job where jobname in ('snow-fetch','snow-publish');
    return;
  end if;
  for b in
    select q.*, r.status_code, r.content, r.created
    from snow.batch q left join net._http_response r on r.id=q.request_id order by region
  loop
    if b.status_code is distinct from 200 or b.content is null then
      if now()-b.started > interval '3 min' then delete from snow.batch; end if;
      return;
    end if;
    if b.region=0 then
      stamp:=substring(b.content from '更新日時：[[:space:]]*[0-9/]+[[:space:]]*[|][[:space:]]*[0-9:]+');
      if stamp is null then raise exception 'missing time'; end if;
    else
      if jsonb_typeof(b.content::jsonb)<>'array' then raise exception 'missing array'; end if;
      rows_json:=rows_json || b.content::jsonb;
    end if;
    fetched:=greatest(fetched,b.created);
    n:=n+1;
  end loop;
  if n<>11 or exists(
    select from jsonb_array_elements(rows_json) x
    where coalesce(x->>'colorClass','') !~ '^[0-3]$'
       or coalesce(x->>'gis_multiline','') !~ '^(MULTI)?LINESTRING'
  ) then raise exception 'invalid segments'; end if;

  insert into public.snow_latest values (1,fetched,stamp,coalesce((
    select jsonb_agg(jsonb_build_object('colorClass',x->'colorClass','gis_multiline',x->'gis_multiline'))
    from jsonb_array_elements(rows_json) x
  ),'[]')) on conflict(id) do update set
    fetched_at=excluded.fetched_at,heading=excluded.heading,segments=excluded.segments;
  delete from net._http_response where id in (select request_id from snow.batch);
  delete from snow.batch;
end $$;

select cron.schedule('snow-fetch','4,14,24,34,44,54 * * * *','select snow.start_batch()');
select cron.schedule('snow-publish','* * * * *','select snow.finish_batch()');
