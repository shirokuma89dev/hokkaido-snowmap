import { useEffect, useState } from "react";

export type Meta = { demo: boolean; paused?: boolean; failed?: boolean; fetchedAt: string | null };

export function useSnapshot<T extends Meta>(source: string, field: keyof T) {
  const [data, setData] = useState<T | null>();
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const get = () => fetch(`./data/${source}.json`, { signal: controller.signal, cache: "no-cache" });
      // 電波が一瞬切れただけで通行止めが消えないよう、1回だけやり直す。
      const response = await get().catch(() => new Promise(done => setTimeout(done, 800)).then(get));
      if (!response.ok) throw new Error();
      const value = await response.json();
      if (!Array.isArray(value[field]) || typeof value.demo !== "boolean") throw new Error();
      setData(old => old && !old.failed && old.fetchedAt === value.fetchedAt &&
        !value.failed ? old : value);
    }
    async function refresh() {
      try { await load(); }
      catch {
        if (!controller.signal.aborted) setData(old => old ? { ...old, failed: true } : null);
      }
    }
    void refresh();
    const timer = setInterval(refresh, 15 * 60_000);
    return () => { clearInterval(timer); controller.abort(); };
  }, [source, field]);
  return data;
}

export function elapsed(milliseconds: number) {
  const minutes = Math.max(0, Math.floor(milliseconds / 60000));
  if (minutes < 60) return `${minutes}分前`;
  if (minutes < 24 * 60) return `${Math.floor(minutes / 60)}時間前`;
  return `${Math.floor(minutes / 60 / 24)}日前`;
}

export function Freshness({ data }: { data: Meta | null | undefined }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  if (data === undefined) return <small>読み込み中</small>;
  if (!data) return <small><b>読み込めませんでした</b></small>;
  if (data.demo) return <small><b>デモ（合成データ）</b></small>;
  const time = Date.parse(data.fetchedAt ?? "");
  if (!Number.isFinite(time)) return <small>{data.failed ? <b>更新できませんでした</b> : "取得時刻不明"}</small>;
  const age = now - time;
  const clock = new Date(time).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", dateStyle: "medium", timeStyle: "short" });
  return <small title={`${clock}に取得`}>
    {data.paused && <b>自動更新停止中　</b>}
    {data.failed && <b>更新できず前回分　</b>}
    {age >= 30 * 60000 ? <b>{elapsed(age)}</b> : elapsed(age)}に取得
  </small>;
}
