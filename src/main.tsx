import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "maplibre-gl/dist/maplibre-gl.css";
import "@fontsource/ibm-plex-sans-jp/500.css";
import "@fontsource/ibm-plex-sans-jp/600.css";
import "@fontsource/ibm-plex-sans-condensed/latin-600.css";
import "./style.css";
import { closuresInView, type Closure, type VisibleRoad, type View } from "./closures";
import { useGlide } from "./glide";
import { type Segment } from "./hkd/parse";
import { latest } from "./hkd/status";
import { Back, ClosedMark, External, Next, Moon, Pin, RouteSign, Share, Star, StarOff, Sun } from "./icons";
import { createMap } from "./map";
import { distance, nearestPlace } from "./places/places";
import { onRoute, routeSnow, type Route } from "./routes/search";
import { Search, favorites, favoriteLimit, lookup, toggleFavorite } from "./Search";
import { useSheet } from "./sheet";
import { Freshness, useSnapshot, type Meta } from "./snapshot";

type Unmapped = { id: string; name: string; from?: string; to?: string; place?: string; reason?: string; until?: string | null; winter?: boolean };
type Restrictions = Meta & { features: Closure[]; unmapped?: Unmapped[] };
type Roads = Meta & { all: boolean; features: Segment[] };

function reopening(until: string | null | undefined, withTime = false, withYear = false) {
  if (until === undefined) return "再開日は不明";
  if (until === null) return "再開日は未発表";
  const [, year, month, day, hour, minute] = until.match(/(\d+)-(\d+)-(\d+)T(\d+):(\d+)/)!.map(Number);
  const time = !withTime || (hour === 23 && minute === 59) ? "" : `${hour}時${minute ? `${minute}分` : ""}`;
  const ahead = year - new Date().getFullYear();
  return `${withYear ? `${year}年` : ahead === 0 ? "" : ahead === 1 ? "来年" : `${year}年`}${month}月${day}日${time}まで`;
}
const cause = (reason?: string) => reason && reason !== "その他" ? reason : "";
// 「道道1号 小樽定山渓線」を番号と路線名に分ける。
const split = (name: string) => [name.split(/\s/)[0], name.split(/\s+/).slice(1).join(" ")];

const everywhere = { west: -180, east: 180, south: -90, north: 90 };

const title = (road: VisibleRoad) => split(road.name)[1] || road.place || road.name;

const wideQuery = matchMedia("(min-width: 760px)");
const useWide = () => useSyncExternalStore(
  done => { wideQuery.addEventListener("change", done); return () => wideQuery.removeEventListener("change", done); }, () => wideQuery.matches);

function App() {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<ReturnType<typeof createMap> | null>(null);
  const snapshot = useSnapshot<Roads>("hkd", "features");
  // 期限切れの作業実績を現在の「除雪中」として描画しない。
  const roads = useMemo(() => snapshot?.paused ? { ...snapshot, features: [] } : snapshot, [snapshot]);
  const restrictions = useSnapshot<Restrictions>("closures", "features");
  const wide = useWide();
  const [view, setView] = useState<View | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme !== "light");
  const [selected, setSelected] = useState("");
  const [route, setRoute] = useState<Route | null>(null);
  const [error, setError] = useState("");
  const [folded, setFolded] = useState(false);
  const panel = useSheet(expanded, setExpanded, folded, setFolded);
  const foldedNow = useRef(folded);
  foldedNow.current = folded && !expanded && !wide;
  // 行き先を選んだら、たたんだパネルも要点まで戻して結果を見せる。地図が中心を決める前に、戻した後の高さを伝える。
  const showPeek = () => { setExpanded(false); setFolded(false); if (foldedNow.current) { foldedNow.current = false; measure(); } };
  const peek = useRef<HTMLDivElement>(null);
  const body = useRef<HTMLDivElement>(null);

  // パネルの見えている高さを、地図の操作ボタンの位置と「この範囲」の計算に使う。
  const measure = () => {
    const top = document.querySelector<HTMLElement>(".search")!;
    // たたんだときは見出しの下端までを見せる。
    const head = peek.current!.querySelector(".head"), bottom = parseFloat(getComputedStyle(peek.current!).paddingBottom);
    const height = foldedNow.current && head ? Math.round(head.getBoundingClientRect().bottom - peek.current!.getBoundingClientRect().top + bottom)
      : peek.current!.offsetHeight;
    document.documentElement.style.setProperty("--peek", `${height}px`);
    map.current?.setInset(wideQuery.matches ? { top: 0, bottom: 0 } : { top: top.offsetTop + top.offsetHeight, bottom: height });
  };
  useEffect(() => {
    const observer = new ResizeObserver(measure);
    observer.observe(peek.current!);
    observer.observe(document.querySelector(".search")!);
    return () => observer.disconnect();
  }, [wide]);
  useEffect(measure, [folded, expanded]);

  const loaded = roads !== undefined && restrictions !== undefined;
  useEffect(() => {
    if (!loaded) return;
    setSelected("");
    setError("");
    try {
      map.current = createMap(container.current!, {
        onExitRoute: () => setRoute(null),
        onView: setView,
        onSelect: key => { setSelected(key); if (key) showPeek(); },
        // 地図を触ったらパネルが自分で沈む。場所を空けると同時に、たためることを動きで伝える。
        onDrag: () => { setExpanded(false); setFolded(true); },
        onError: () => setError("地図の一部を読み込めませんでした。通信を確かめて、開き直してください。"),
      });
      measure();
    } catch { setError("地図を表示できませんでした。別のブラウザで開いてください。"); }
    return () => map.current?.remove();
  }, [loaded, dark]);

  const selection = useMemo(() => route ? { route, snow: routeSnow(route, roads?.features ?? []) } : null, [route, roads]);
  useEffect(() => {
    map.current?.updateRoads(roads?.features ?? [], restrictions?.features ?? [], !!roads?.delayed, selection, restrictions?.unmapped);
  }, [selection, dark, restrictions, roads]);

  // 表示中の範囲、または検索した路線の通行止め。範囲に1つもなければ、近い所を outside に入れる。
  const { closed, outside } = useMemo(() => {
    if (!view || !restrictions) return { closed: [], outside: [] };
    const all = { ...view, ...everywhere };
    if (route) {
      // 位置を照合できない規制も、路線名が合えば落とさずに載せる。
      const unmapped = (restrictions.unmapped ?? []).filter(item => onRoute(item.name, route.key)).map((item): VisibleRoad =>
        ({ ...item, key: item.id, label: `${item.name} ${item.winter ? "冬期" : ""}通行止め`, note: "", winter: !!item.winter, at: null }));
      return { closed: [...closuresInView(restrictions.features.filter(f => onRoute(f.properties.name, route.key)), all), ...unmapped], outside: [] };
    }
    const closed = closuresInView(restrictions.features, view);
    return { closed, outside: closed.length ? [] : closuresInView(restrictions.features, all).filter(road => !road.winter).slice(0, 3) };
  }, [route, restrictions, view]);
  const current = closed.filter(road => !road.winter), seasonal = closed.filter(road => road.winter);
  const road = [...closed, ...outside].find(item => item.key === selected);

  useEffect(() => {
    function dismiss(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.isComposing || event.repeat) return;
      if (selected) map.current?.back();
      else if (route) map.current?.exitRoute();
    }
    window.addEventListener("keydown", dismiss);
    return () => window.removeEventListener("keydown", dismiss);
  }, [selected, route]);

  // PC では一覧が常に見えているため、行き先が1つに決まるときだけ面を押せるようにする。
  const first = closed.length > 1 ? null : closed[0] ?? outside[0];

  const home = view && view.zoom >= 8 ? nearestPlace(view.center, view.zoom).name : null;
  const place = view && (home ? `${home}周辺` : "北海道");

  const [starred, setStarred] = useState(favorites);
  const starKey = route?.key ?? home;
  const full = !!starKey && !starred.includes(starKey) && starred.length >= favoriteLimit;
  // 満杯なら押せない理由を、ボタンの形のまま短く見せる。説明文は読まれないため置かない。
  const star = !starKey ? null : full ? <span className="star full"><StarOff />{favoriteLimit}件まで</span>
    : <button className="round star" aria-pressed={starred.includes(starKey)} aria-label={`${starKey}をお気に入りにする`}
      title={starred.includes(starKey) ? "お気に入りから外す" : "お気に入りにする"}
      onClick={() => setStarred(toggleFavorite(starKey))}><Star on={starred.includes(starKey)} /></button>;
  const [opening, setOpening] = useState("");
  async function openFavorite(name: string) {
    setOpening(name);
    try {
      const found = await lookup(name, AbortSignal.timeout(15000));
      showPeek();
      if ("place" in found) { setRoute(null); map.current?.goTo(found.place); } else setRoute(found.route);
    } catch { setError(`${name}を読み込めませんでした。もう一度押してください。`); }
    setOpening("");
  }
  // 共有するのは市町村名か路線名だけ。地図の座標を入れると、拡大して見ていた自宅の場所まで伝わってしまう。
  const [sharing, setSharing] = useState<"" | "menu" | "copied">("");
  const link = new URL(location.pathname, location.origin);
  if (route) link.searchParams.set("route", route.key); else if (home) link.searchParams.set("place", home);
  const shareText = `${route ? route.key : place ?? "北海道"}の除雪と通行止め｜Hokkaido Snowmapで確認`;
  // 標準の共有画面がない環境（多くのPC）では、Xへの投稿とリンクのコピーを出す。
  const canShare = "share" in navigator;
  async function share() {
    if (!canShare) return setSharing(sharing ? "" : "menu");
    // url を別に渡すと、共有先によってはリンクが文より先に入る。文の後ろにリンクを続けた1つの文章で渡す。
    try { await navigator.share({ text: `${shareText}\n${link.href}` }); } catch { /* 閉じただけ */ }
  }
  const shareButton = <div className="share">
    <button className="round" aria-label="共有する" title="共有する" aria-expanded={canShare ? undefined : !!sharing} onClick={share}><Share /></button>
    {sharing && <div className="menu">
      <a href={`https://x.com/intent/post?${new URLSearchParams({ text: shareText, url: link.href })}`} target="_blank" rel="noopener" onClick={() => setSharing("")}>Xに投稿する</a>
      <button onClick={() => navigator.clipboard.writeText(link.href).then(() => setSharing("copied"), () => setSharing(""))}>
        {sharing === "copied" ? "コピーしました" : "リンクをコピーする"}</button>
    </div>}
  </div>;
  useEffect(() => setSharing(""), [link.href]);
  // 共有されたリンクで開いたときは、その市町村か路線を1回だけ開く。開いたらアドレスから外し、再読み込みで戻されないようにする。
  const [linked, setLinked] = useState(() => { const query = new URLSearchParams(location.search); return query.get("place") ?? query.get("route"); });
  useEffect(() => {
    if (!linked || !map.current) return;
    history.replaceState(null, "", location.pathname);
    setLinked(null);
    void openFavorite(linked);
  }, [linked, roads, restrictions]);
  // 検索欄のすぐ下に並べる。今見ている所は押せなくする。
  const shortcuts = !starred.length ? <p className="hint"><span>よく見る所は</span><Star on={false} /><span>で登録できます</span></p>
    : <ul className="shortcuts" aria-label="お気に入り">{starred.map(name =>
    <li key={name}><button aria-current={name === starKey || undefined} aria-busy={opening === name} onClick={() => name !== starKey && openFavorite(name)}>
      {/^(国道|道道)/.test(name) ? <RouteSign name={name} /> : <Pin />}<span>{name}</span></button></li>)}</ul>;
  // 見出しの町の実績を優先する。隣町の「除雪中」を、見出しの町のことだと読ませない。
  const { snow, target, town } = useMemo(() => {
    const none = { snow: null, target: null, town: "" };
    if (!view || !roads) return none;
    const all = { ...everywhere, center: view.center };
    const found = selection ? latest(selection.snow, all)
      : home && latest(roads.features, view, at => nearestPlace(at, view.zoom).name === home) || latest(roads.features, view);
    const at = found?.at ?? (selection ? null : latest(roads.features.map(f => ({ ...f, properties: { ...f.properties, colorClass: 0 } })), all)?.at ?? null);
    return { snow: found?.colorClass ?? null, target: at, town: at ? nearestPlace(at, view.zoom).name : "" };
  }, [view, roads, selection, home]);
  const elsewhere = snow !== null && !route && !!home && town !== home;
  // 除雪の場所がもう画面に見えていれば、押しても枠と同じことが出るだけなので、押せる形にしない。
  const away = !!target && !!view && (target[0] < view.west || target[0] > view.east || target[1] < view.south || target[1] > view.north);
  const covered = !route || route.key.startsWith("国道");

  const open = (road: VisibleRoad) => { showPeek(); map.current?.point(road); };
  const list = useGlide<HTMLUListElement>();
  useEffect(() => { body.current?.scrollTo(0, 0); }, [route]);

  const row = (road: VisibleRoad, away = false) => <li key={road.key} data-key={road.key}>
    <button className="row" onClick={() => open(road)}>
      <RouteSign name={road.name} />
      <strong>{title(road)}</strong>
      <small>{[split(road.name)[1] && road.place, away && view && road.at ? `約${Math.round(distance(view.center, road.at))}km先` : reopening(road.until, true)].filter(Boolean).join("・")}</small>
      <Next />
    </button>
  </li>;
  const group = (title: string, roads: VisibleRoad[], away = false) => roads.length > 0 && <>
    <li key={title} data-key={title} className="group"><h3>{title}</h3>{!away && <span>{roads.length}か所</span>}</li>
    {roads.map(item => row(item, away))}
  </>;

  const ready = !!view && !!restrictions && !(restrictions.failed && !restrictions.fetchedAt);
  const closedTile = <>
    <span className="name"><ClosedMark />通行止め</span>
    <span className="value">{ready ? <><b>{closed.length}</b>か所</> : restrictions === undefined ? "…" : "確認できません"}</span>
    <small>{ready && (closed.length === 0 ? outside[0]?.at ? `最寄りは約${Math.round(distance(view.center, outside[0].at))}km先` : "掲載なし"
      : current.length === 0 ? "すべて冬期通行止め" : seasonal.length ? `うち冬期 ${seasonal.length}か所` : `${title(current[0])}${current.length > 1 ? " ほか" : ""}`)}</small>
  </>;
  const snowText = [roads?.delayed ? "当時除雪中" : "除雪中", "3時間以内", "3〜9時間", "3〜9時間"];
  const snowTile = <>
    <span className="name"><i className="swatch" data-still={roads?.delayed || undefined} data-snow={snow ?? (route ? "route" : "none")} />{!elsewhere && snow != null && snow > 0 ? "除雪からの経過" : "除雪（国道など）"}</span>
    <span className="value">{roads === undefined || (roads && !view) ? "…" : !roads ? "確認できません" : !covered ? "対象外" : roads.paused ? "確認できません" : snow === null ? "情報なし" : elsewhere ? town : snowText[snow]}</span>
    <small>{!roads || roads.paused ? "" : !covered ? "道道の情報はなし" : snow === null ? target ? `最寄りは${town}周辺` : "未除雪とは限りません" : elsewhere ? `付近で${snow ? "除雪後" : ""}${snowText[snow]}` : home || route ? `${town}の一部の区間` : `${town}など`}</small>
  </>;

  // スマホの要点には場所が少ないため、注意書きは一覧の先頭に置く。
  const note = roads?.delayed ? <small className="note">除雪の状況と経過時間は前回更新時点のものです。</small> : !roads?.paused && <small className="note">除雪は市道・生活道路を含みません。<br />灰色の道も未除雪とは限りません。</small>;
  const fresh = <Freshness sources={[["除雪", roads], ["通行止め", restrictions]]} />;
  return <main>
    <div ref={container} id="map" />
    <a className="credit" href="https://www.openstreetmap.org/copyright">© OpenStreetMap</a>
    <div className="console">
      <header>
        <h1><span className="brand">Hokkaido Snowmap</span><small>北海道の除雪と通行止め</small></h1><span className="tag">非公式</span>
        <button className="round theme" aria-label="暗い画面" aria-pressed={dark} title={dark ? "明るい画面にする" : "暗い画面にする"}
          onClick={() => {
            document.documentElement.dataset.theme = dark ? "light" : "dark";
            setDark(!dark);
            try { localStorage.setItem("snowmap.theme", dark ? "light" : "dark"); } catch { /* 保存は任意 */ }
          }}>{dark ? <Sun /> : <Moon />}</button>
      </header>
      <Search below={shortcuts} routeName={route?.key} onExitRoute={() => map.current?.exitRoute()} onPlace={place => { setRoute(null); showPeek(); map.current?.goTo(place); }}
        onRoute={next => { showPeek(); setRoute(next); }} />
      <section data-nosnippet="" className="panel" ref={panel} data-expanded={expanded || undefined} data-folded={foldedNow.current || undefined} aria-label={road ? "通行止めの詳細" : "この範囲の状況"}>
        <div className="peek" ref={peek} onClick={event => { if (foldedNow.current && !(event.target as Element).closest("button")) setFolded(false); }}>
          <button className="handle" aria-label={expanded ? "一覧を閉じる" : folded ? "パネルを開く" : "パネルをたたむ"} aria-expanded={!foldedNow.current} onClick={() => expanded ? setExpanded(false) : setFolded(!folded)} />
          {error && <p className="alert" role="alert">{error}</p>}
          {road ? <Detail road={road} fresh={<Freshness sources={[["通行止め", restrictions]]} />} onBack={() => map.current?.back()} /> : <>
            {route && <div className="bar"><button className="back" onClick={() => setRoute(null)}><Back /><span>戻る</span></button></div>}
            <div className="head">
              {route ? <>
                <RouteSign name={route.key} />
                <div><h2>{route.key}</h2>{route.name && <small>{route.name}</small>}</div>
                {star}{shareButton}
              </> : <><h2>{place ?? "読み込み中"}</h2><span className="tag">非公式</span>{star}{view && shareButton}</>}
            </div>
            <div className="tiles">
              {wide && first ? <button className="tile" onClick={() => open(first)}>{closedTile}<Next /></button>
                : wide || !(closed.length || outside.length) ? <div className="tile">{closedTile}</div>
                : <button className="tile" aria-expanded={expanded} aria-controls="list" onClick={() => setExpanded(!expanded)}>{closedTile}<Next /></button>}
              {roads?.paused && covered ? <a className="tile" href="https://info-road.hdb.hkd.mlit.go.jp/snowplow/pc/top.html" target="_blank" rel="noreferrer">
                <span className="name">除雪（国道など）</span>
                <span className="value">公式地図へ <External /></span>
                <small>最新情報を取得できません</small>
              </a> : target && away ? <button className="tile" onClick={() => snow === null ? map.current?.goTo({ name: "", kana: "", at: target }) : map.current?.spot(target, snow)}>{snowTile}<Next /></button>
                : <div className="tile">{snowTile}</div>}
            </div>
            <ul className="legend" data-paused={roads?.paused || undefined} aria-label="地図の線の見方">
              {!roads?.paused && <>
              <li><i className="swatch" data-snow="0" data-still />{snowText[0]}</li>
              <li><i className="swatch" data-snow="1" />{wide && "除雪後"}{snowText[1]}</li>
              <li><i className="swatch" data-snow="2" />{wide && "除雪後"}{snowText[2]}</li>
              </>}
              {wide && <li><i className="swatch" data-snow={route ? "route" : "none"} />{route ? "選択路線" : "除雪情報なし"}</li>}
              <li><i className="swatch" data-snow="closed" />通行止め</li>
            </ul>
            {(wide || roads?.delayed) && note}
            {fresh}
          </>}
        </div>
        <div className="body" id="list" ref={body}>
          {!wide && !road && note}
          {!road && <ul ref={list}>
            {group(route || seasonal.length ? "通行止め" : "この範囲の通行止め", current)}
            {group("冬期通行止め", seasonal)}
            {group("近くの通行止め", outside, true)}
          </ul>}
          <footer>
            <strong className="name">北海道の除雪と通行止め</strong>
            <p>公開情報をもとに、除雪実績と通行止めを表示する非公式の地図です。除雪は国道と一部の高速道路だけが対象です。</p>
            <p>除雪 <a href="https://info-road.hdb.hkd.mlit.go.jp/snowplow/pc/top.html">北海道開発局<External /></a></p>
            <p>通行止め <a href="https://www.road-info-prvs.mlit.go.jp/roadinfo/pc/">北海道地区道路情報<External /></a></p>
            <p>地図 <a href="https://openfreemap.org/">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a></p>
            <p><a href="https://github.com/shirokuma89dev/hokkaido-snowmap#お問い合わせ">開発者へのお問い合わせ（GitHub）<External /></a></p>
          </footer>
        </div>
      </section>
    </div>
  </main>;
}

function Detail({ road, fresh, onBack }: { road: VisibleRoad; fresh: ReactNode; onBack: () => void }) {
  const [number, name] = split(road.name);
  return <div className="detail">
    <div className="bar"><button className="back" onClick={onBack}><Back /><span>戻る</span></button>{fresh}</div>
    <div className="head"><RouteSign name={road.name} /><div><h2>{name || number}</h2><small>{[name && number, road.place].filter(Boolean).join("・")}</small></div></div>
    <p className="state"><ClosedMark />{road.label.slice(road.name.length).trim() || "通行止め"}</p>
    <dl>
      <dt>いつまで</dt><dd>{reopening(road.until, true, true)}</dd>
      {cause(road.reason) && <><dt>理由</dt><dd>{road.reason}</dd></>}
      {road.from ? <><dt>区間</dt><dd>{!road.to || road.to === road.from ? `${road.from}の一部` : <><span>{road.from}</span><span>〜 {road.to}</span></>}</dd></>
        : road.place && <><dt>場所</dt><dd>{road.place}</dd></>}
      {!road.at && <><dt>地図</dt><dd>位置を確認できないため、線では表示していません</dd></>}
    </dl>
  </div>;
}

createRoot(document.getElementById("root")!).render(<App />);
