import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "maplibre-gl/dist/maplibre-gl.css";
import "./style.css";
import { statuses, type Segment } from "./hkd/parse";
import { createMap } from "./map";
import { Freshness, useSnapshot, type Meta } from "./snapshot";
import { CityList } from "./sapporo/CityList";
import type { Closure } from "./closures";

type Restrictions = Meta & { features: Closure[]; missing: number; unmapped?: { id: string; name: string; winter: boolean }[] };
type Roads = Meta & { all: boolean; features: Segment[] };

function App() {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<ReturnType<typeof createMap> | null>(null);
  const roads = useSnapshot<Roads>("hkd", "features");
  const restrictions = useSnapshot<Restrictions>("closures", "features");
  const [winter, setWinter] = useState(false);
  const [nearby, setNearby] = useState<Closure[]>([]);
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState(statuses.map(() => true));
  const [error, setError] = useState("");

  useEffect(() => {
    if (roads === undefined || restrictions === undefined) return;
    try {
      map.current = createMap(container.current!, roads?.features ?? [], restrictions?.features ?? [],
        () => setError("地図の一部を読み込めませんでした"));
    } catch { setError("地図を表示できませんでした"); }
    return () => map.current?.remove();
  }, [roads, restrictions]);

  function toggle(index: number) {
    const next = active.map((visible, i) => i === index ? !visible : visible);
    map.current?.setVisible(next);
    setActive(next);
  }

  return <>
    <div ref={container} id="map" />
    <aside aria-label="地図の表示設定">
      <div className="heading">
        <h1>{roads?.all === false ? "石狩・空知" : "北海道"}の除雪実績</h1>
        {roads && roads.features.length > 0 && <button onClick={() => map.current?.overview()}>全域を見る</button>}
      </div>
      <div role="status">{error}</div>
      <div className="stamp"><Freshness data={roads} /></div>
      {roads && <div className="filters" role="group" aria-label="除雪実績の表示切替">
        {statuses.map(({ label }, index) =>
          <button key={label} aria-label={label}
            aria-pressed={active[index]} onClick={() => toggle(index)}>
            <i />{index ? label : "作業中"}<span className="switch" aria-hidden="true" />
          </button>)}
      </div>}
      <div className="actions">
        <button onClick={() => {
          setNearby(map.current?.nearby() ?? []);
          dialog.current?.showModal();
        }}><i className="closure-line" />通行止め<span className="hint">{winter ? "冬期を含む" : "冬期を除く"}</span></button>
        <CityList />
      </div>
      {restrictions === null && <b>規制情報を取得できません</b>}
      {restrictions?.failed && <b>規制情報の更新失敗</b>}
      <dialog ref={dialog} aria-labelledby="closure-title">
        <header>
          <strong id="closure-title">表示範囲の通行止め</strong>
          <button onClick={() => dialog.current?.close()}>閉じる</button>
        </header>
        <section>
          <Freshness data={restrictions} />
          {restrictions && <label className="winter">
            冬期通行止めも表示
            <input type="checkbox" checked={winter} onChange={event => {
              const value = event.target.checked;
              setWinter(value);
              map.current?.setWinter(value, () => setNearby(map.current?.nearby() ?? []));
            }} />
          </label>}
          <p>冬期は公式区分に従います。工事など長期の規制も含まれます。</p>
          {restrictions && restrictions.missing > 0 && <p>位置情報などが不足し、地図に載らない規制があります。</p>}
          {restrictions && !nearby.length && <p>この範囲に表示中の規制線はありません。</p>}
          {nearby.map((road, i) => <article key={i}>
            <button onClick={() => {
              dialog.current?.close();
              map.current?.focus(road);
            }}>{road.properties.label}</button>
          </article>)}
          {restrictions?.unmapped?.some(r => !r.winter || winter) && <details>
            <summary>地図に未反映の通行止め（全道）</summary>
            {restrictions.unmapped.filter(r => !r.winter || winter).map(r =>
              <article key={r.id}>{r.name}　{r.winter ? "冬期通行止め" : "通行止め"}</article>)}
          </details>}
          <a href="https://www.road-info-prvs.mlit.go.jp/roadinfo/pc/">最新の規制を北海道地区道路情報で確認</a>
        </section>
      </dialog>
      <div className="meta">
        <details>
          <summary>非公式・出典</summary>
          <a href="https://info-road.hdb.hkd.mlit.go.jp/snowplow/pc/top.html">北海道開発局</a>
          <p>北海道開発局、道路情報提供システム、札幌市の情報を独自に加工しています。開発局の除雪実績の公式更新時刻は不明です。作業中は提供時点の直近15分に作業があった区間です。</p>
          <p>線のない道路は未除雪とは限りません。実績は現在の路面状態や通行の安全を保証しません。</p>
        </details>
      </div>
    </aside>
  </>;
}

createRoot(document.getElementById("root")!).render(<App />);
