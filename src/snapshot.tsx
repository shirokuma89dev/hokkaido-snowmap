import { parseLatest } from "./hkd/live";
import { snowDisplay } from "./hkd/manual";
import { useEffect, useMemo, useState } from "react";

// updatedAt は提供元が示す更新日時（除雪のみ）。fetchedAt はこちらの取得時刻で、同じ回の判定と予備の表示に使う。
export type Meta = { demo: boolean; paused?: boolean; delayed?: boolean; manual?: boolean; failed?: boolean; fetchedAt: string | null; updatedAt?: string | null };

// 電波が一瞬切れただけで情報が消えないよう、1回だけやり直す。
export async function getJson(path: string, signal: AbortSignal) {
  const get = async () => {
    if (path === "hkd" && location.hostname === "hokkaido-snowmap.shirokuma89.dev") {
      const response = await fetch("https://hokkaido-snowmap-data.takaki-5dc.workers.dev/snow.json", {
        signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
      });
      if (!response.ok) throw new Error(String(response.status));
      return parseLatest(await response.json());
    }
    const response = await fetch(`./data/${path}.json`, { signal, cache: "no-cache" });
    if (!response.ok) throw new Error(`${response.status}`);
    return response.json();
  };
  return get().catch(error => {
    if (signal.aborted) throw error;
    return new Promise(done => setTimeout(done, 800)).then(get);
  });
}

export function useSnapshot<T extends Meta>(source: string, field: keyof T) {
  const [data, setData] = useState<T | null>();
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const value = await getJson(source, controller.signal);
      if (!Array.isArray(value[field]) || typeof value.demo !== "boolean") throw new Error();
      setData(old => old && !old.failed && old.paused === value.paused && old.fetchedAt === value.fetchedAt &&
        !value.failed ? old : value);
    }
    let lastCheck = 0;
    let pending = false;
    async function refresh() {
      if (pending) return;
      pending = true;
      lastCheck = Date.now();
      try { await load(); }
      catch {
        if (!controller.signal.aborted) setData(old => old ? { ...old, failed: true } : null);
      }
      finally { pending = false; }
    }
    const interval = 10 * 60_000;
    void refresh();
    let timer = setInterval(refresh, interval);
    function resume() {
      if (document.hidden || pending || Date.now() - lastCheck < 60_000) return;
      clearInterval(timer);
      void refresh();
      timer = setInterval(refresh, interval);
    }
    document.addEventListener("visibilitychange", resume);
    return () => {
      document.removeEventListener("visibilitychange", resume);
      clearInterval(timer);
      controller.abort();
    };
  }, [source, field]);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (source !== "hkd" || !data || data.demo) return;
    const { remaining } = snowDisplay(data.fetchedAt, data.updatedAt, Date.now());
    if (!remaining) return;
    const timer = setTimeout(() => setTick(n => n + 1), remaining + 1);
    return () => clearTimeout(timer);
  }, [data, source, tick]);
  return useMemo(() => {
    if (source !== "hkd" || !data || data.demo) return data;
    const { state } = snowDisplay(data.fetchedAt, data.updatedAt, Date.now());
    if (state === "expired") return { ...data, paused: true };
    if (state === "delayed") return { ...data, paused: false, delayed: true };
    return data.paused ? { ...data, paused: false, manual: true } : data;
  }, [source, data, tick]);
}

export function elapsed(milliseconds: number) {
  const minutes = Math.max(0, Math.floor(milliseconds / 60000));
  if (minutes < 60) return `${minutes}分前`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}時間前`;
  return `${Math.floor(minutes / 60 / 24)}日前`;
}

// 今日のものは時刻だけ、それより前は日付も付ける。
function stamp(time: number, now: number) {
  const format = (at: number, options: Intl.DateTimeFormatOptions) => new Date(at).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", ...options });
  const day = (at: number) => format(at, { month: "numeric", day: "numeric" });
  return `${day(time) === day(now) ? "" : `${day(time)} `}${format(time, { hour: "numeric", minute: "2-digit" })}`;
}

// 除雪と通行止めは別々に取得している。状態が同じなら1つにまとめ、違うときだけ分けて出す。
export function Freshness({ sources }: { sources: [string, Meta | null | undefined][] }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  const lines = sources.map(([name, data]) => {
    const time = Date.parse(data?.fetchedAt ?? "");
    const known = Number.isFinite(time);
    // 公式の更新日時があればそれだけを出す。ないときは取得時刻で代える。
    const official = Date.parse(data?.updatedAt ?? "");
    const shown = Number.isFinite(official) ? official : time;
    const text = data === undefined ? "読み込み中" : !data ? "読み込めませんでした" : data.demo ? "デモ（合成データ）"
      : !known ? data.failed ? "更新できませんでした" : "取得時刻不明"
      : `${stamp(shown, now)}${shown === official ? "更新" : "取得"}・${data.paused ? "最新情報なし" : data.delayed ? "更新遅延" : data.failed ? "更新できず" : data.manual ? "手動更新" : elapsed(now - shown)}`;
    const clock = known ? new Date(shown).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", dateStyle: "medium", timeStyle: "short" }) : "";
    return { paused: data?.paused || data?.manual || data?.delayed, name, text, clock, official: shown === official, time: known && !data?.failed && !data?.demo ? time : NaN,
      old: !data ? data === null : data.demo || !!data.failed || !!data.paused || !!data.delayed || (known && now - shown >= 30 * 60000) };
  });
  // 数秒違いで取得したものは、分をまたいでも同じ回として扱う。古いほうの時刻を出す。
  lines.sort((a, b) => a.time - b.time);
  const same = lines.every(({ text, time, paused }) => paused === lines[0].paused && (text === lines[0].text || Math.abs(time - lines[0].time) < 2 * 60000));
  // 同じ回の取得なら、公式の更新日時を代表にする。
  if (same) lines.sort((a, b) => Number(b.official) - Number(a.official));
  return <small className="fresh">{(same ? lines.slice(0, 1) : lines).map(({ name, text, clock, old, official }) =>
    <span key={name} data-old={old || undefined} title={clock && `${clock}${official ? "に更新" : "に取得"}`}>{same ? "" : `${name} `}{text}</span>)}</small>;
}
