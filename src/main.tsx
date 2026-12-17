import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "maplibre-gl/dist/maplibre-gl.css";
import "./style.css";
import { statuses, type Segment } from "./hkd/parse";
import { createMap } from "./map";

type Snapshot = { demo: boolean; all: boolean; features: Segment[] };

function App() {
  const container = useRef<HTMLDivElement>(null);
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    let map: ReturnType<typeof createMap> | undefined;
    async function load() {
      const response = await fetch("./data/hkd.json", { signal: controller.signal });
      if (!response.ok) throw new Error();
      const data: Snapshot = await response.json();
      if (!Array.isArray(data.features) || typeof data.demo !== "boolean") throw new Error();
      if (controller.signal.aborted) return;
      map = createMap(container.current!, data.features, () => setError("地図の一部を読み込めませんでした"));
      setSnapshot(data);
    }
    load().catch(() => {
      if (!controller.signal.aborted) setError("地図または除雪データを読み込めませんでした");
    });
    return () => { controller.abort(); map?.remove(); };
  }, []);

  return <>
    <div ref={container} id="map" />
    <footer>
      <div className="heading">
        <strong>{snapshot?.all ? "北海道全域" : "石狩・空知"}の除雪実績</strong>
        <a href="https://info-road.hdb.hkd.mlit.go.jp/snowplow/pc/top.html">北海道開発局</a>
      </div>
      <div role="status">{error || (!snapshot && "読み込み中…")}</div>
      {snapshot && <>
        <div>{snapshot.demo ? "合成データ" : "保存データ・公式更新時刻不明"}（非公式）</div>
        {snapshot.features.length === 0 ? <div>表示できる作業実績はありません</div> :
          <ul>{statuses.map(({ label, color }, index) =>
            <li key={label}><i style={{ background: color }} />{label}
              <b>{snapshot.features.filter(f => f.properties.colorClass === index).length}件</b>
            </li>
          )}</ul>}
      </>}
    </footer>
  </>;
}

createRoot(document.getElementById("root")!).render(<App />);
