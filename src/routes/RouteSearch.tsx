import { useEffect, useRef, useState } from "react";
import { candidates, type Index, type Route } from "./search";
import { RouteSign } from "../icons";
import "./search.css";

async function read(key: string, signal?: AbortSignal) {
  const response = await fetch(`./data/routes/${encodeURIComponent(key)}.json`, { signal });
  if (!response.ok) throw new Error();
  return response.json();
}

type Props = { route: Route | null; onChange: (route: Route | null) => void; count: number | null; expanded: boolean; onToggle: () => void };

export function RouteSearch({ route, onChange, count, expanded, onToggle }: Props) {
  const [index, setIndex] = useState<Index>();
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const request = useRef<AbortController | null>(null);
  const keys = candidates(index ?? {}, input);
  useEffect(() => {
    const controller = new AbortController();
    read("index", controller.signal).then(setIndex).catch(() => {
      if (!controller.signal.aborted) setError("路線データを読み込めませんでした");
    });
    return () => { controller.abort(); request.current?.abort(); };
  }, []);

  function reset(value: string) {
    request.current?.abort();
    setInput(value);
    setLoading(false);
    setError("");
  }

  async function select(key: string) {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    try {
      const lines = await read(key, controller.signal);
      if (controller.signal.aborted) return;
      if (!Array.isArray(lines) || !lines.length) throw new Error();
      reset("");
      onChange({ key, lines });
    } catch {
      if (controller.signal.aborted) return;
      setLoading(false);
      setError("路線を読み込めませんでした");
    }
  }

  return <form className="road-search" role="search" onSubmit={event => {
    event.preventDefault();
    if (keys.length === 1) void select(keys[0]);
  }}>
    {route ? <>
      <div className="selected-road">
        <RouteSign name={route.key} />
        <div className="road-title"><strong>{route.key}</strong>{index?.[route.key] && <small>{index[route.key]}</small>}</div>
        <button className="dismiss" type="button" aria-label="路線検索を解除" title="路線検索を解除" onClick={() => onChange(null)}>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg>
        </button>
      </div>
      <div className="route-summary" aria-live="polite">
        {count ? <button type="button" aria-expanded={expanded} aria-controls="local" onClick={onToggle}>
          通行止め {count}か所
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="m3 6 5 5 5-5"/>
          </svg>
        </button> : <strong>{count === null ? "通行止め情報を確認できません" : "通行止めの掲載なし"}</strong>}
      </div>
    </> : <>
      <div className="search-field">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
          <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>
        </svg>
        <input aria-label="国道・道道の番号" placeholder="国道・道道の番号で検索" disabled={!index}
          value={input} onChange={e => reset(e.target.value)} onKeyDown={e => {
            if (e.key === "Escape") reset("");
          }} />
        {input && <button type="button" onClick={() => reset("")}>消去</button>}
      </div>
      {keys.map(key => <button type="button" key={key} disabled={loading} onClick={() => select(key)}>
        <RouteSign name={key} /><strong>{key}</strong> {index?.[key]}
      </button>)}
      <small aria-live="polite">{error || (loading ? "読み込み中" :
        input && !keys.length ? "該当する路線がありません" : "")}</small>
    </>}
  </form>;
}
