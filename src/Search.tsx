import { useEffect, useRef, useState, type ReactNode } from "react";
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
// お気に入りは並べた順を変えない。最近見た所とは別に、上へ出す。
const favoriteKey = "snowmap.favorites";
export function favorites(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(favoriteKey) ?? "[]");
    return Array.isArray(list) ? list.filter(name => typeof name === "string") : [];
  } catch { return []; }
}
// パネルに1列で並べるため、5件までにする。
export const favoriteLimit = 5;
export function toggleFavorite(name: string): string[] {
  const saved = favorites();
  const list = saved.includes(name) ? saved.filter(old => old !== name) : saved.length < favoriteLimit ? [...saved, name] : saved;
  try { localStorage.setItem(favoriteKey, JSON.stringify(list)); } catch { /* 保存は任意 */ }
  return list;
}
function remember(name: string) {
  try { localStorage.setItem(recentKey, JSON.stringify([name, ...recents().filter(old => old !== name)].slice(0, 4))); } catch { /* 保存は任意 */ }
}

// 市町村ならその場所、路線なら線の形と名前を返す。
export async function lookup(name: string, signal: AbortSignal): Promise<{ place: Place } | { route: Route }> {
  const place = places.find(item => item.name === name);
  if (place) return { place };
  const [lines, index] = await Promise.all([read(name, signal), read("index", signal).catch(() => ({}))]);
  if (!Array.isArray(lines) || !lines.length) throw new Error();
  return { route: { key: name, name: (index as Index)[name] ?? "", lines } };
}

const limit = 7;
export function Search({ onPlace, onRoute, below, routeName, onExitRoute }: { routeName?: string; onExitRoute: () => void; onPlace: (place: Place) => void; onRoute: (route: Route) => void; below?: ReactNode }) {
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
  const known = (name: string) => places.some(place => place.name === name) || index?.[name] !== undefined;
  const starred = typed ? [] : favorites().filter(known);
  const groups: [string, string[]][] = typed
    ? [["", [...findPlaces(input).map(place => place.name), ...candidates(index ?? {}, input)].slice(0, limit)]]
    : [["お気に入り", starred], ["最近見た所", recents().filter(name => known(name) && !starred.includes(name))]];
  const names = groups.flatMap(([, list]) => list);

  function finish(name: string) {
    remember(name);
    setInput("");
    setOpen(false);
    field.current?.blur();
  }
  async function select(name: string) {
    request.current?.abort();
    setError("");
    const controller = request.current = new AbortController();
    setLoading(name);
    try {
      const found = await lookup(name, controller.signal);
      finish(name);
      if ("place" in found) onPlace(found.place);
      else onRoute(found.route);
    } catch {
      if (!controller.signal.aborted) setError(`${name}を読み込めませんでした。もう一度押してください。`);
    }
    if (!controller.signal.aborted) setLoading("");
  }
  const message = error || (typed && !names.length ? "見つかりません。市町村名か、国道・道道の番号を入れてください。" : "");

  return <form className="search" role="search" onSubmit={event => {
    event.preventDefault();
    if (typed && names.length) void select(names[0]);
  }} onFocus={event => {
    // お気に入りのボタンに触れただけでは候補を開かない。開くとボタンが消え、押せなくなる。
    if (event.target !== (field.current as EventTarget)) return;
    setOpen(true);
    if (!index && error) setAttempt(attempt + 1);
  }} onBlur={event => {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }} onKeyDown={event => {
    if (event.key !== "Escape" || (!open && !input)) return;
    event.stopPropagation();
    setInput("");
    setOpen(false);
    field.current?.blur();
  }}>
    <label className="field">
      <Glass />
      <input ref={field} aria-label="市町村名か、国道・道道の番号" placeholder={(!open && routeName) || "市町村名・路線番号"} enterKeyHint="search" autoComplete="off"
        onClick={() => setOpen(true)}
        value={input} onChange={event => { request.current?.abort(); setLoading(""); setInput(event.target.value); if (index) setError(""); setOpen(true); }} />
      {!input && !open && routeName && <button type="button" className="round" aria-label={`${routeName}の絞り込みを解除`} title="路線の絞り込みを解除"
        onClick={event => { event.preventDefault(); onExitRoute(); }}><Close /></button>}
      {input && <button type="button" className="round" aria-label="入力を消す" onClick={() => { setInput(""); field.current?.focus(); }}><Close /></button>}
    </label>
    {open && (names.length > 0 || message) ? <div className="results">
      {groups.filter(([, list]) => list.length).map(([heading, list]) => <section key={heading}>
        {heading && <h2>{heading}</h2>}
        <ul>{list.map(name => <li key={name}>
          <button type="button" aria-busy={loading === name} onClick={() => select(name)}>
            {index?.[name] === undefined ? <Pin /> : <RouteSign name={name} />}
            <strong>{name}</strong>{index?.[name] && <small>{index[name]}</small>}
          </button>
        </li>)}</ul>
      </section>)}
      <p role="status">{message}</p>
    </div> : below}
  </form>;
}
