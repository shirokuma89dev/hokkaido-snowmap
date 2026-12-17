import { RouteSearch } from "./routes/RouteSearch";
import { onRoute, routeSnow, type Route } from "./routes/search";
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "maplibre-gl/dist/maplibre-gl.css";
import "@fontsource/ibm-plex-sans-jp/500.css";
import "@fontsource/ibm-plex-sans-jp/600.css";
import "@fontsource/ibm-plex-sans-condensed/latin-600.css";
import "./style.css";
import { type Segment } from "./hkd/parse";
import { useGlide } from "./glide";
import { createMap } from "./map";
import { Freshness, useSnapshot, type Meta } from "./snapshot";
import { ClosedMark, External, Next, RouteSign } from "./icons";
import { closuresInView, type Closure, type VisibleRoad, type View } from "./closures";

type Restrictions = Meta & { features: Closure[]; unmapped?: { name: string }[] };
type Roads = Meta & { all: boolean; features: Segment[] };

function reopening(until: string | null | undefined, withTime = false) {
  if (until === undefined) return "再開日は不明";
  if (until === null) return "再開日は未発表";
  const [, year, month, day, hour, minute] = until.match(/(\d+)-(\d+)-(\d+)T(\d+):(\d+)/)!.map(Number);
  const time = !withTime || (hour === 23 && minute === 59) ? "" : `${hour}時${minute ? `${minute}分` : ""}`;
  const ahead = year - new Date().getFullYear();
  return `${ahead === 0 ? "" : ahead === 1 ? "来年" : `${year}年`}${month}月${day}日${time}まで`;
}
const cause = (reason?: string) => reason && reason !== "その他" ? reason : "";

function App() {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<ReturnType<typeof createMap> | null>(null);
  const roads = useSnapshot<Roads>("hkd", "features");
  const restrictions = useSnapshot<Restrictions>("closures", "features");
  const [view, setView] = useState<View | null>(null);
  const [expanded, setExpanded] = useState(() => matchMedia("(min-width: 760px)").matches);
  const [dark, setDark] = useState(() => {
    try { return localStorage.getItem("snowmap.theme") !== "light"; } catch { return true; }
  });
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (roads === undefined || restrictions === undefined) return;
    setSelected("");
    setError("");
    try {
      map.current = createMap(container.current!, roads?.features ?? [], restrictions?.features ?? [], setView, key => {
          setSelected(key);
          if (key) setExpanded(true);
        },
        () => setError("地図の一部を読み込めませんでした。通信を確かめて、開き直してください。"));
    } catch { setError("地図を表示できませんでした。別のブラウザで開いてください。"); }
    return () => map.current?.remove();
  }, [roads, restrictions, dark]);

  const [route, setRoute] = useState<Route | null>(null);
  const selection = useMemo(() => route ? { route, snow: routeSnow(route, roads?.features ?? []) } : null, [route, roads]);
  useEffect(() => {
    map.current?.selectRoute(selection);
  }, [selection, dark, restrictions, roads]);

  const closed = useMemo(() => {
    if (!view || !restrictions) return [];
    if (!route) return closuresInView(restrictions.features, view);
    const matching = restrictions.features.filter(f => onRoute(f.properties.name, route.key));
    return closuresInView(matching, { west: -180, east: 180, south: -90, north: 90, center: view.center });
  }, [route, restrictions, view]);
  const list = useGlide<HTMLUListElement>();
  // 地図で選んだ道も、一覧の見える位置に出す。
  useEffect(() => {
    const row = list.current?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (!row) return;
    // 行が開く動きの途中では高さが決まらないため、終わってから送る。
    let current = true;
    Promise.allSettled(list.current!.getAnimations().map(animation => animation.finished)).then(() => {
      if (!current) return;
      row.scrollIntoView({ block: "nearest" });
    });
    return () => { current = false; };
  }, [list, selected]);

  const row = (road: VisibleRoad) => {
    const open = selected === road.key;
    return <li key={road.key} data-key={road.key}>
      <button aria-pressed={open} onClick={() => open ? map.current?.back() : map.current?.point(road)}>
        <RouteSign name={road.name} />
        <strong>{road.place ?? road.name}</strong>
        <time data-soon={(road.until && Date.parse(road.until) - Date.now() < 30 * 86400000) || undefined}>{reopening(road.until)}</time>
        {open && <span className="detail">
          {road.name}
          <small>{[cause(road.reason), reopening(road.until, true)].filter(Boolean).join("、")}</small>
          {road.from && <small>{road.from} から {road.to}</small>}
          <small>もう一度押すと元の範囲に戻ります</small>
        </span>}
      </button>
    </li>;
  };
  const current = closed.filter(road => !road.winter);
  const seasonal = closed.filter(road => road.winter);
  // 位置未照合の規制だけがある路線で「掲載なし」と断定しない。
  const unknown = route && !closed.length && restrictions?.unmapped?.some(item => onRoute(item.name, route.key));
  const routeCount = view && restrictions && !restrictions.failed && !unknown ? closed.length : null;
  return <main data-route={route?.key} data-theme={dark ? "dark" : "light"}>
    <div className="top">
      <h1>北海道の除雪と通行止め</h1>
      <span>非公式</span>
      <a href="https://www.road-info-prvs.mlit.go.jp/roadinfo/pc/">公式情報<External /></a>
      <button aria-label="ダークモード" aria-pressed={dark} title={dark ? "明るい画面にする" : "暗い画面にする"}
        onClick={() => {
          setDark(!dark);
          try { localStorage.setItem("snowmap.theme", dark ? "light" : "dark"); } catch { /* 保存は任意 */ }
        }}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <circle cx="12" cy="12" r="8" /><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" />
        </svg>
      </button>
    </div>
    <RouteSearch route={route} count={routeCount} expanded={expanded} onToggle={() => setExpanded(!expanded)} onChange={next => {
      setRoute(next);
      setSelected("");
      setExpanded(!next && matchMedia("(min-width: 760px)").matches);
    }} />
    <div ref={container} id="map" />
    <section className="legend" aria-labelledby="snow-title">
      <h2 id="snow-title">除雪の状況</h2>
      <div>
        {route ? <>
          <span>通行止め <Freshness data={restrictions} /></span>
          <span>除雪 <Freshness data={roads} /></span>
        </> : <Freshness data={roads} />}
        <small className="credit"><a href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a></small></div>
      <ul><li>作業中</li><li>3時間以内</li><li>3〜9時間</li><li>{route ? "選択路線" : "データなし"}</li></ul>
    </section>
    <aside aria-label={route ? "路線の通行止め" : "この範囲の通行止め"}>
      <div role="status">{error}</div>
      {!route && <button className="count" aria-expanded={expanded} aria-controls="local" onClick={() => setExpanded(!expanded)}>
        <ClosedMark /><h2>この範囲の通行止め</h2><Freshness data={restrictions} />
        {view && restrictions && <span><b>{current.length}</b>か所</span>}<Next />
      </button>}
      <div id="local" hidden={!expanded || (!!route && !routeCount)}>
        <ul ref={list}>
          {current.map(row)}
          {seasonal.length > 0 && <li key="winter" data-key="winter" className="group"><h2>冬期通行止め</h2><span><b>{seasonal.length}</b>か所</span></li>}
          {seasonal.map(row)}
        </ul>
      </div>
    </aside>
  </main>;
}

createRoot(document.getElementById("root")!).render(<App />);
