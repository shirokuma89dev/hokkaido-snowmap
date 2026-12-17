import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "maplibre-gl/dist/maplibre-gl.css";
import "./style.css";
import { statuses, type Segment } from "./hkd/parse";
import { createMap } from "./map";
import { Freshness, useSnapshot, type Meta } from "./snapshot";
import { CityList } from "./sapporo/CityList";

type Roads = Meta & { all: boolean; features: Segment[] };

function App() {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<ReturnType<typeof createMap> | null>(null);
  const roads = useSnapshot<Roads>("hkd", "features");
  const [counts, setCounts] = useState<number[]>();
  const [active, setActive] = useState(statuses.map(() => true));
  const [error, setError] = useState("");

  useEffect(() => {
    if (roads === undefined) return;
    try {
      map.current = createMap(container.current!, roads?.features ?? [], setCounts,
        () => setError("地図の一部を読み込めませんでした"));
    } catch { setError("地図を表示できませんでした"); }
    return () => map.current?.remove();
  }, [roads]);

  function toggle(index: number) {
    const next = active.map((visible, i) => i === index ? !visible : visible);
    map.current?.setVisible(next);
    setActive(next);
  }

  return <>
    <div ref={container} id="map" />
    <footer>
      <div className="heading">
        <strong>{roads?.all === false ? "石狩・空知" : "国道等"}の除雪実績</strong>
        {roads && roads.features.length > 0 && <button onClick={() => map.current?.overview()}>全体表示</button>}
        <CityList />
      </div>
      <div role="status">{error}</div>
      {roads && counts && counts.every(n => n === 0) && <div role="status">この範囲に表示できる実績はありません</div>}
      {roads && <div className="filters" role="group" aria-label="表示範囲内の実績件数と表示切替">
        {statuses.map(({ label, color }, index) =>
          <button key={label} aria-label={label + (counts ? ` ${counts[index]}件` : " 集計中")}
            aria-pressed={active[index]} onClick={() => toggle(index)}>
            <i style={{ background: color }} />{index ? label : "作業中"}
            <strong>{counts?.[index] ?? "–"}<small>件</small></strong>
          </button>)}
      </div>}
      <div className="meta">
        <a href="https://info-road.hdb.hkd.mlit.go.jp/snowplow/pc/top.html">北海道開発局</a>
        <span><Freshness data={roads} /></span>
      </div>
      <details>
        <summary>非公式・画面内の件数と作業区分について</summary>
        <p>北海道開発局と札幌市の情報を独自に加工しています。国道等の公式更新時刻は不明です。作業中は提供時点の直近15分に作業があった区間です。</p>
        <p>件数は非表示の区分も含みます。線のない道路は未除雪とは限りません。実績は現在の路面状態や通行の安全を保証しません。</p>
      </details>
    </footer>
  </>;
}

createRoot(document.getElementById("root")!).render(<App />);
