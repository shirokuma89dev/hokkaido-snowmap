import { useEffect, useState } from "react";

export type Meta = { demo: boolean; failed?: boolean; fetchedAt: string | null };

export function useSnapshot<T extends Meta>(source: string, field: keyof T) {
  const [data, setData] = useState<T | null>();
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const response = await fetch(`./data/${source}.json`, { signal: controller.signal, cache: "no-cache" });
      if (!response.ok) throw new Error();
      const value = await response.json();
      if (!Array.isArray(value[field]) || typeof value.demo !== "boolean") throw new Error();
      setData(value);
    }
    load().catch(() => { if (!controller.signal.aborted) setData(null); });
    return () => controller.abort();
  }, [source, field]);
  return data;
}

export function Freshness({ data }: { data: Meta | null | undefined }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(timer);
  }, []);
  if (data === undefined) return <>読み込み中…</>;
  if (!data) return <b>読み込み失敗</b>;
  if (data.demo) return <b>デモ（合成データ）</b>;
  const time = Date.parse(data.fetchedAt ?? "");
  return <>
    {data.failed && <b>更新失敗・前回分　</b>}
    {!Number.isFinite(time) ? "保存データ・取得時刻不明" : <>
      {now - time >= 30 * 60000 && <b>取得から30分以上　</b>}
      {new Date(time).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", dateStyle: "short", timeStyle: "short" })} 取得
    </>}
  </>;
}
