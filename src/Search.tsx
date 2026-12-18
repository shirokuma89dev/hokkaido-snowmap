import { useEffect, useRef, useState } from "react";
import { candidates, type Index, type Route } from "./routes/search";
import { findPlaces, places, type Place } from "./places/places";
import { getJson } from "./snapshot";
import { Close, Pin, RouteSign, Search as Glass } from "./icons";

const read = (key: string, signal: AbortSignal) => getJson(`routes/${encodeURIComponent(key)}`, signal);

// 最初に表示する札幌市には、いつでも戻れるようにしておく。市町村名か路線番号。どちらも重ならないため、名前だけで区別できる。
const recentKey = "snowmap.recent";
function recents(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(recentKey) ?? '["札幌市"]');
    return Array.isArray(list) ? list.filter(name => typeof name === "string") : [];
  } catch { return []; }
}
function remember(name: string) {
  try { localStorage.setItem(recentKey, JSON.stringify([name, ...recents().filter(old => old !== name)].slice(0, 4))); } catch { /* 保存は任意 */ }
}

const limit = 7;
export function Search({ onPlace, onRoute }: { onPlace: (place: Place) => void; onRoute: (route: Route) => void }) {
  const [index, setIndex] = useState<Index>();
  const [input, setInput] = useState("");
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState("");
  const request = useRef<AbortController | null>(null);
  const field = useRef<HTMLInputElement>(null);
  // 読み込めなかったときは、次に検索欄を開いたときにもう一度試す。
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    read("index", controller.signal).then(list => { setIndex(list); setError(""); }).catch(() => {
      if (!controller.signal.aborted) setError("路線の一覧を読み込めませんでした。市町村名では探せます。");
    });
    return () => controller.abort();
  }, [attempt]);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    if (!open) return;
    // iOSでは候補のclickより先に、移動先のないblurが起きることがある。
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !field.current?.form?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", closeOutside, true);
    return () => document.removeEventListener("pointerdown", closeOutside, true);
  }, [open]);

  const typed = input.trim() !== "";
  const names = typed
    ? [...findPlaces(input).map(place => place.name), ...candidates(index ?? {}, input)].slice(0, limit)
    : recents().filter(name => places.some(place => place.name === name) || index?.[name] !== undefined);

  function finish(name: string) {
    remember(name);
    setInput("");
    setOpen(false);
    field.current?.blur();
  }
  async function select(name: string) {
    request.current?.abort();
    setError("");
    const place = places.find(item => item.name === name);
    if (place) { finish(name); return onPlace(place); }
    const controller = request.current = new AbortController();
    setLoading(name);
    try {
      const lines = await read(name, controller.signal);
      if (!Array.isArray(lines) || !lines.length) throw new Error();
      finish(name);
      onRoute({ key: name, name: index?.[name] ?? "", lines });
    } catch {
      if (!controller.signal.aborted) setError(`${name}を読み込めませんでした。もう一度押してください。`);
    }
    if (!controller.signal.aborted) setLoading("");
  }
  const message = error || (typed && !names.length ? "見つかりません。市町村名か、国道・道道の番号を入れてください。" : "");

  return <form className="search" role="search" onSubmit={event => {
    event.preventDefault();
    if (typed && names.length) void select(names[0]);
  }} onFocus={() => { setOpen(true); if (!index && error) setAttempt(attempt + 1); }} onBlur={event => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onKeyDown={event => {
    if (event.key !== "Escape") return;
    setInput("");
    setOpen(false);
    field.current?.blur();
  }}>
    <label className="field">
      <Glass />
      <input ref={field} aria-label="市町村名か、国道・道道の番号" placeholder="市町村名・路線番号" enterKeyHint="search" autoComplete="off"
        onClick={() => setOpen(true)}
        value={input} onChange={event => { request.current?.abort(); setLoading(""); setInput(event.target.value); if (index) setError(""); setOpen(true); }} />
      {input && <button type="button" className="round" aria-label="入力を消す" onClick={() => { setInput(""); field.current?.focus(); }}><Close /></button>}
    </label>
    {open && (names.length > 0 || message) && <div className="results">
      {!typed && <h2>最近見た所</h2>}
      <ul>{names.map(name => <li key={name}>
        <button type="button" aria-busy={loading === name} onClick={() => select(name)}>
          {index?.[name] === undefined ? <Pin /> : <RouteSign name={name} />}
          <strong>{name}</strong>{index?.[name] && <small>{index[name]}</small>}
        </button>
      </li>)}</ul>
      <p role="status">{message}</p>
    </div>}
  </form>;
}
