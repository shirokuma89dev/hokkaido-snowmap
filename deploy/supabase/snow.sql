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

-- 既存環境ではここから commit までを実行。ジョブの登録と有効・無効は維持する。
begin;
select pg_advisory_xact_lock(741210);
create table if not exists snow.retry(
  singleton boolean primary key default true check(singleton),
  failures int not null, reason text not null, resume_at timestamptz not null
);
alter table snow.retry enable row level security;
alter table snow.retry add column if not exists scheduled boolean not null default false;
alter table snow.retry add column if not exists original_heading text;

create or replace function snow.request_region(n int) returns bigint language sql set search_path='' as $$
  select net.http_get(
    url := 'https://info-road.hdb.hkd.mlit.go.jp/snowplow/' ||
      case when n=0 then 'pc/view_01.html' else 'json/dspMlineZl16_'||n||'.json' end,
    timeout_milliseconds := 60000
  );
$$;

create or replace function snow.clear_batch() returns void language sql set search_path='' as $$
  delete from net._http_response where id in (select request_id from snow.batch);
  delete from snow.batch;
$$;

-- 毎分の公開処理と同時に起動しても、10分ごとの取得機会を逃さない。
create or replace function snow.start_batch() returns void language plpgsql set search_path='' as $$
begin
  perform pg_advisory_xact_lock(741210);
  if exists(select from snow.batch)
     or exists(select from snow.retry where resume_at>now()) then return; end if;
  update snow.retry set scheduled=false,original_heading=null;
  insert into snow.batch select n,snow.request_region(n),now() from generate_series(0,10) n;
end $$;

create or replace function snow.finish_batch() returns void language plpgsql set search_path='' as $$
declare
  b record;
  rows_json jsonb := '[]';
  stamp text;
  fetched timestamptz;
  n int := 0;
  missing int;
  delay_until timestamptz;
  retry_after text;
  failures_so_far int;
  pending snow.retry%rowtype;
  failed_regions int[];
  limited boolean;
  wait_minutes int;
begin
  if not pg_try_advisory_xact_lock(741210) then return; end if;
  select * into pending from snow.retry;
  if pending.scheduled then
    if now()<pending.resume_at then return; end if;
    if not exists(select from snow.batch) then
      perform snow.start_batch();
      return;
    end if;
    -- 同じ10分枠の成功応答だけを再利用。時刻のページも毎回確認する。
    if exists(select from snow.batch where floor(extract(epoch from started)/600)
                                        <>floor(extract(epoch from now())/600)) then
      perform snow.clear_batch();
      perform snow.start_batch();
      return;
    end if;
    delete from net._http_response r using snow.batch q
      where r.id=q.request_id and (q.region=0 or r.status_code is distinct from 200 or r.content is null);
    update snow.batch q set request_id=snow.request_region(region),started=now()
      where not exists(select from net._http_response where id=q.request_id);
    update snow.retry set scheduled=false;
    return;
  end if;
  if not exists(select from snow.batch) then return; end if;
  -- 明示的な拒否は手動確認まで停止。応答の保存期限が切れても再開しない。
  if exists (
    select from snow.batch q join net._http_response r on r.id=q.request_id
    where r.status_code in (401,403) or r.content ilike '%Request Rejected%'
       or (r.status_code=200 and q.region>0 and ltrim(r.content) like '<%')
  ) then
    perform cron.alter_job(jobid, active := false) from cron.job where jobname in ('snow-fetch','snow-publish');
    raise warning 'snow: access denied or unexpected HTML';
    return;
  end if;

  -- 全地域の応答を待ち、複数の Retry-After のうち最も遅い時刻を守る。
  if exists(select from snow.batch q left join net._http_response r on r.id=q.request_id
            where r.id is null and now()-q.started < interval '90 seconds') then return; end if;
  failures_so_far:=coalesce(pending.failures,0);
  select array_agg(q.region),bool_or(r.status_code=429)
    into failed_regions,limited
    from snow.batch q left join net._http_response r on r.id=q.request_id
    where r.status_code is null or r.status_code in (408,429) or r.status_code>=500
       or (r.status_code=200 and r.content is null);
  for b in
    select r.status_code,r.headers from snow.batch q join net._http_response r on r.id=q.request_id
    where r.status_code=429 or r.status_code>=500
  loop
    retry_after:=coalesce(b.headers->>'retry-after',b.headers->>'Retry-After');
    if retry_after is not null then
      begin
        delay_until:=greatest(delay_until,case when retry_after ~ '^[0-9]+$'
          then now()+make_interval(secs=>retry_after::float8) else retry_after::timestamptz end);
      exception when data_exception then
        delay_until:=greatest(delay_until,now()+interval '1 hour');
      end;
    end if;
  end loop;

  if failed_regions is not null then
    wait_minutes:=case failures_so_far when 0 then 1 when 1 then 1 when 2 then 10 when 3 then 20 else 60 end;
    if limited then wait_minutes:=greatest(wait_minutes,10); end if;
    delay_until:=greatest(delay_until,date_trunc('minute',now())+make_interval(mins=>wait_minutes));
    select substring(r.content from '更新日時：[[:space:]]*[0-9/]+[[:space:]]*[|][[:space:]]*[0-9:]+')
      into stamp from snow.batch q join net._http_response r on r.id=q.request_id
      where q.region=0 and r.status_code=200;
    insert into snow.retry(failures,reason,resume_at,scheduled,original_heading)
    values(failures_so_far+1,'retry regions '||failed_regions::text,delay_until,true,coalesce(pending.original_heading,stamp))
    on conflict(singleton) do update set failures=excluded.failures,reason=excluded.reason,
      resume_at=excluded.resume_at,scheduled=true,original_heading=excluded.original_heading;
    if wait_minutes=1 and stamp is not null and delay_until<now()+interval '2 minutes' then return; end if;
    perform snow.clear_batch();
    return;
  end if;

  -- 例外でバッチの解放まで巻き戻ると、同じ入力を毎分再処理してしまう。
  begin
    for b in
      select q.*, r.status_code, r.content, r.created
      from snow.batch q left join net._http_response r on r.id=q.request_id order by region
    loop
      if b.status_code is distinct from 200 or b.content is null then
        raise exception 'region % HTTP %', b.region,coalesce(b.status_code::text,'timeout');
      end if;
      if b.region=0 then
        stamp:=substring(b.content from '更新日時：[[:space:]]*[0-9/]+[[:space:]]*[|][[:space:]]*[0-9:]+');
        if stamp is null then raise exception 'missing time'; end if;
        if stamp<>pending.original_heading then
          perform snow.clear_batch();
          perform snow.start_batch();
          return;
        end if;
      else
        if jsonb_typeof(b.content::jsonb)<>'array' then raise exception 'missing array'; end if;
        rows_json:=rows_json || b.content::jsonb;
      end if;
      fetched:=greatest(fetched,b.created);
      n:=n+1;
    end loop;
    if n<>11 or exists(
      select from jsonb_array_elements(rows_json) x
      where jsonb_typeof(x->'colorClass') is distinct from 'number'
         or coalesce(x->>'colorClass','') !~ '^[0-3]$'
         or not (x ? 'gis_multiline')
         or (x->>'gis_multiline') !~ '^(MULTI)?LINESTRING'
    ) then raise exception 'invalid segments'; end if;

    -- 座標が null の区間は推測せず除外。全件欠損を実績ゼロとして公開しない。
    select count(*) into missing from jsonb_array_elements(rows_json) x where x->>'gis_multiline' is null;
    if missing>0 then
      if missing=jsonb_array_length(rows_json) then raise exception 'no geometry'; end if;
      raise warning 'snow: % segments without geometry',missing;
    end if;
    insert into public.snow_latest values (1,fetched,stamp,coalesce((
      select jsonb_agg(jsonb_build_object('colorClass',x->'colorClass','gis_multiline',x->'gis_multiline'))
      from jsonb_array_elements(rows_json) x where x->>'gis_multiline' is not null
    ),'[]')) on conflict(id) do update set
      fetched_at=excluded.fetched_at,heading=excluded.heading,segments=excluded.segments;
    delete from snow.retry;
  exception when data_exception or raise_exception then
    insert into snow.retry(failures,reason,resume_at)
    values(0,left(sqlerrm,120),now())
    on conflict(singleton) do update set failures=excluded.failures,reason=excluded.reason,resume_at=excluded.resume_at;
    raise warning 'snow: %',sqlerrm;
  end;
  perform snow.clear_batch();
end $$;
commit;

select cron.schedule('snow-fetch','4,14,24,34,44,54 * * * *','select snow.start_batch()');
select cron.schedule('snow-publish','* * * * *','select snow.finish_batch()');
