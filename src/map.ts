import { simplifyBackground } from "./places/background";
import { addRouteLayer, displayRoute, routeBounds, type Selection } from "./routes/layer";
import { addDirections } from "./hkd/directions";
import { Map, NavigationControl, GeolocateControl, Popup, LngLatBounds, type LngLatLike } from "maplibre-gl";
import type { ExpressionSpecification, GeoJSONSource, StyleSpecification } from "maplibre-gl";
import { addClosures, closureKey, closureMarks, type Closure, type View, type VisibleRoad } from "./closures";
import { exactZoom, smooth } from "./smooth";
import { centered } from "./hkd/center";
import { bandLayout, bandOpacity, snowBed, snowBand, snowBandOffset, snowOffset, snowOldWidth, snowWidth } from "./hkd/strokes";
import { statuses, type Segment } from "./hkd/parse";
import { placeZoom, type Place } from "./places/places";
import { closedImage, signImage, signs, type Sign } from "./signs";

const viewKey = "snowmap.view";
const home = { center: { lng: 141.3544, lat: 43.0618 }, zoom: 10 };
function initialView() {
  try {
    const [lon, lat, zoom] = JSON.parse(localStorage.getItem(viewKey) ?? "[]");
    if ([lon, lat, zoom].every(Number.isFinite) && Math.abs(lat) <= 85 && Math.abs(lon) <= 180) {
      return { center: { lng: lon, lat }, zoom };
    }
  } catch { /* 保存領域が使えなくても地図は表示する。 */ }
  return home;
}

// 森の緑、水の青、市街地の灰で地形を見分けられるようにし、除雪と通行止めの線より目立たせない。
const light = { land: "#f1f4f6", far: "#e2eaed", water: "#b5d0e3", wood: "#e0e9ec", grass: "#e4ecec", town: "#e9edf1", building: "#d5d9de",
  road: "#ffffff", major: "#ffffff", casing: "#b3bcc5", cityText: "#10161c", townText: "#44505b", riverText: "#2d6787", halo: "#ffffff" };
const night = { land: "#18222c", far: "#17212a", water: "#070d14", wood: "#151f27", grass: "#17222a", town: "#1d2833", building: "#263340",
  road: "#2f3d4a", major: "#40505f", casing: "#121a22", cityText: "#eef3f7", townText: "#b2bfcb", riverText: "#7391ad", halo: "#0d141c" };

// 公式の提供対象は開発局が管理する国道と高速道路。有料の高速道路は管理者を見分けられないため含めない。
const covered: ExpressionSpecification = ["any", ["==", ["get", "class"], "trunk"],
  ["all", ["==", ["get", "class"], "motorway"], ["!", ["has", "toll"]]]];

export function localize(style: StyleSpecification, noData: string, dark = false) {
  const color = dark ? night : light;
  for (const layer of style.layers) {
    // 立体建物は背景の配色を覆うため、平面の輪郭だけを使う。
    if (layer.type === "raster" || layer.id === "building-3d") layer.layout = { visibility: "none" };
    if (layer.type === "background") {
      // 広域のタイルには森の形がないため、引いたときは陸全体を森寄りの色にする。
      layer.paint = { "background-color": ["interpolate", ["linear"], ["zoom"], 6.8, color.far, 7.6, color.land] };
    }
    if (layer.type === "line") {
      layer.paint = { ...layer.paint, "line-color": layer.id.includes("casing") ? color.casing
        : /^(waterway|park)/.test(layer.id) ? color.water : /motorway|trunk|primary/.test(layer.id) ? ["case", covered, noData, color.major] : color.road };
    }
    if (layer.type === "fill") {
      layer.paint = { "fill-color": layer.id === "water" ? color.water : layer.id === "building" ? color.building
        : /wood/.test(layer.id) ? color.wood : /^park|grass|wetland|pitch|cemetery/.test(layer.id) ? color.grass
        : /^landuse|aeroway/.test(layer.id) ? color.town : color.land };
      if (layer.id === "park") layer.minzoom = 7.2;
      if (layer.id === "building") {
        layer.paint["fill-opacity"] = ["interpolate", ["linear"], ["zoom"], 14, 0, 16, 0.45, 18, 0.75];
      }
    }
    if (layer.type !== "symbol" || !layer.layout) continue;
    // バス停名は丁目名と重複しやすい。駅と空港は目印として残す。
    if (layer.id === "poi_transit") layer.filter = ["in", ["get", "class"], ["literal", ["rail", "airport"]]];
    if (layer.id === "label_other") {
      layer.layout["text-font"] = ["Noto Sans Regular"];
      layer.layout["text-size"] = ["interpolate", ["linear"], ["zoom"], 8, 9, 12, 10, 15, 12];
      layer.layout["text-padding"] = ["interpolate", ["linear"], ["zoom"], 12, 2, 15, 36, 18, 16];
    }
    const city = layer.id.startsWith("label_city");
    if (city) {
      layer.layout["text-variable-anchor"] = ["bottom", "right", "left", "top"];
      layer.layout["text-radial-offset"] = 0.45;
      delete layer.layout["text-offset"];
    }
    if (city) layer.layout["text-size"] = 15;
    if (layer.id === "label_town") layer.layout["text-size"] = 13;
    // 幹線は路線番号の標識があるため、道に沿った路線名は出さない。
    if (/^poi_r|^highway-name-major/.test(layer.id)) layer.layout.visibility = "none";
    if (layer.id.includes("shield")) {
      // 一覧と同じ標識にする。重なった路線は先頭の番号だけ出す。
      layer.layout["icon-image"] = ["case", ["==", ["slice", ["get", "ref"], 0, 1], "E"], "expressway",
        ["match", ["get", "class"], ["trunk", "trunk_construction", "motorway", "motorway_construction"], "national", "prefectural"]];
      layer.layout["text-field"] = ["let", "end", ["index-of", ";", ["get", "ref"]],
        ["case", ["<", ["var", "end"], 0], ["get", "ref"], ["slice", ["get", "ref"], 0, ["var", "end"]]]];
      layer.layout["text-font"] = ["Noto Sans Bold"];
      layer.layout["text-size"] = 9.5;
      layer.layout["icon-size"] = 0.88;
      layer.layout["text-offset"] = [0, -0.05];
      layer.layout["symbol-spacing"] = 420;
    }
    // 暗い画面では標識が線や地名より目立つため、少し沈める。
    layer.paint = layer.id.includes("shield") ? { "text-color": "#fff", "icon-opacity": dark ? 0.8 : 1 }
      : { ...layer.paint, "text-color": city ? color.cityText : layer.id.startsWith("water") ? color.riverText : color.townText,
        "text-halo-color": color.halo, "text-halo-width": 1.5 };
    const field = layer.layout["text-field"];
    if (field && JSON.stringify(field).includes('"name:latin"')) {
      layer.layout["text-field"] = ["coalesce", ["get", "name:ja"], ["get", "name"], ["get", "name:latin"]];
    }
  }
  simplifyBackground(style, color.water, color.townText);
  return style;
}

function extend(bounds: LngLatBounds, { type, coordinates }: Segment["geometry"] | Closure["geometry"]) {
  for (const [lon, lat] of type === "LineString" ? coordinates : coordinates.flat()) bounds.extend([lon, lat]);
}

export function createMap(container: HTMLElement,
  { onExitRoute, onView, onSelect, onDrag, onError }: { onExitRoute: () => void; onView: (view: View) => void; onSelect: (key: string) => void; onDrag: () => void; onError: () => void }) {
  let features: Segment[] = [];
  let closures: Closure[] = [];
  let delayed = false;
  const activeLabel = () => delayed ? "当時除雪中" : "除雪中";
  const css = getComputedStyle(container);
  const color = (name: string) => css.getPropertyValue(name).trim();
  const view = initialView();
  const map = new Map({ container, ...view, minZoom: 0, maxZoom: 18, attributionControl: false,
    dragRotate: false, touchPitch: false, locale: {
      "NavigationControl.ZoomIn": "拡大", "NavigationControl.ZoomOut": "縮小",
      "GeolocateControl.FindMyLocation": "現在地を表示", "GeolocateControl.LocationNotAvailable": "現在地を取得できません",
    } });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.on("error", onError);
  map.on("styleimagemissing", ({ id }) => {
    if (id in signs) map.addImage(id, signImage(id as Sign), { pixelRatio: 3 });
  });
  map.addControl(new NavigationControl({ showCompass: false }), "bottom-right");
  map.addControl(new GeolocateControl({ fitBoundsOptions: { maxZoom: 12 } }), "bottom-right");
  const whole = document.createElement("button");
  whole.textContent = "全道";
  whole.title = "北海道の全体を表示";
  whole.onclick = overview;
  map.addControl({
    onAdd() {
      const group = document.createElement("div");
      group.className = "maplibregl-ctrl maplibregl-ctrl-group";
      group.append(whole);
      return group;
    },
    onRemove() { /* 地図と一緒に取り除かれる。 */ },
  }, "bottom-right");
  map.setStyle("https://tiles.openfreemap.org/styles/liberty", {
    localIdeographFontFamily: '"Hiragino Sans", "Noto Sans JP", sans-serif',
    transformStyle: (_, style) => ({ ...localize(style, color("--no-data"), document.documentElement.dataset.theme !== "light"),
      transition: { duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 240, delay: 0 } }),
  });

  const popup = new Popup({ closeButton: false, closeOnClick: false, offset: 14, maxWidth: "260px" });
  // 通行止めへ寄る前の表示範囲。寄っている間は一覧を入れ替えず、閉じたらここへ戻す。
  let origin: { center: LngLatLike; zoom: number } | null = null;
  let chosen = "";
  let chosenAt: LngLatLike | null = null;
  function show(at: LngLatLike, text: string, kind: string, note = "") {
    const body = document.createElement("div");
    body.append(text);
    if (note) body.append(Object.assign(document.createElement("small"), { textContent: note }));
    popup.setLngLat(at).setDOMContent(body).addTo(map);
    popup.getElement().dataset.kind = kind;
  }
  function showSnow(at: LngLatLike, colorClass: number) {
    show(at, colorClass === 0 ? activeLabel() : `除雪後${statuses[colorClass].label}`, `snow${Math.min(colorClass, 2)}`,
      "情報を取得した時点");
  }
  function choose(key: string, at: LngLatLike | null = null) {
    chosen = key;
    chosenAt = at;
    popup.remove();
    const ids = closures.filter(({ properties }) => closureKey(properties) === key).map(({ properties }) => properties.id);
    if (map.getLayer("closedFocus")) map.setFilter("closedFocus", ["in", ["get", "id"], ["literal", key ? ids : []]]);
    onSelect(key);
  }

  // スマホでは検索欄とパネルが地図に重なる。隠れていない部分だけを表示範囲として扱う。
  let inset = { top: 0, bottom: 0 };
  const visible = () => {
    const { clientWidth: width, clientHeight: height } = container;
    return { width, top: inset.top, bottom: Math.max(inset.top + 1, height - inset.bottom), height };
  };
  function setInset(next: typeof inset) {
    const first = !inset.bottom && next.bottom > 0;
    inset = next;
    updateMinZoom();
    // 初めて開いたときは、札幌が検索欄とパネルの間の中央に来るようにする。
    if (first && view === home) map.easeTo({ center: home.center, offset: offset(), duration: 0 });
    if (chosenAt) {
      const { x, y } = map.project(chosenAt);
      const { width, top, bottom } = visible();
      if (x < 0 || x > width || y < top + 16 || y > bottom - 16) map.easeTo({ center: chosenAt, offset: offset(), duration: 400 }, { visiting: true });
    }
    if (!chosen) reportView();
  }
  const offset = (): [number, number] => [0, (inset.top - inset.bottom) / 2];

  let routeReady = false;
  let selection: Selection | null = null;
  let previous: { center: LngLatLike; zoom: number } | null = null;
  // 角の丸め方はズームで変わるため、段階が変わったら形を作り直す。
  // 止まってから差し替えると道が動いて見えるので、拡大縮小の途中で替える。作った形は段階ごとに覚えておく。
  const shapeZoom = () => Math.min(exactZoom, Math.round(map.getZoom()));
  let shape = shapeZoom();
  const made = new WeakMap<object, globalThis.Map<number, unknown>>();
  function shaped<T>(list: object, make: () => T): T {
    const byZoom = made.get(list) ?? new globalThis.Map();
    made.set(list, byZoom);
    if (!byZoom.has(shape)) byZoom.set(shape, make());
    return byZoom.get(shape) as T;
  }
  function drawRoads() {
    shape = shapeZoom();
    displayRoute(map, selection && { ...selection, snow: shaped(selection.snow, () => smooth(centered(selection!.snow), shape)) },
      shaped(features, () => smooth(centered(features), shape)), closures);
    map.getSource<GeoJSONSource>("closures")!.setData({ type: "FeatureCollection", features: shaped(closures, () => smooth(closures, shape)) });
  }
  map.on("zoom", () => { if (routeReady && shapeZoom() !== shape) drawRoads(); });
  function exitRoute() {
    previous = null;
    map.stop();
    onExitRoute();
  }
  const timeLabel = (): ExpressionSpecification => ["case", ["==", ["get", "colorClass"], 0], activeLabel(), ["concat", "除雪後", ["get", "label"]]];
  function updateRoads(snow: Segment[], closed: Closure[], stale: boolean, next: Selection | null, unmapped: { id: string }[] = []) {
    if ((features !== snow || delayed !== stale) && popup.isOpen()) popup.remove();
    features = snow;
    if (delayed !== stale) {
      delayed = stale;
      if (routeReady) map.setLayoutProperty("times", "text-field", timeLabel());
    }
    if (closures !== closed) {
      closures = closed;
      if (routeReady) map.getSource<GeoJSONSource>("closedMarks")!.setData(closureMarks(closures));
      if (chosen) {
        if (closures.some(c => closureKey(c.properties) === chosen) || unmapped.some(c => c.id === chosen)) choose(chosen, chosenAt);
        else {
          origin = null;
          choose("");
        }
      }
    }
    // 同じ路線の更新ではカメラと選択を維持する。
    if (next?.route.key === selection?.route.key) {
      selection = next;
      if (routeReady) drawRoads();
      return;
    }
    choose("");
    origin = null;
    whole.textContent = next ? "全体" : "全道";
    whole.title = next ? "路線の全体を表示" : "北海道の全体を表示";
    if (next && !selection) previous = { center: map.getCenter(), zoom: map.getZoom() };
    selection = next;
    updateMinZoom();
    if (routeReady) drawRoads();
    if (next) overview();
    else if (previous) {
      map.easeTo({ ...previous, duration: 400 });
      previous = null;
    }
  }

  map.once("load", () => {
    map.addSource("snow", { type: "geojson", tolerance: 0, data: { type: "FeatureCollection", features: smooth(centered(features), shape) } });
    const before = map.getStyle().layers.find(layer => layer.type === "symbol" && layer.layout?.["text-field"])?.id;
    addRouteLayer(map, before);
    const layout = { "line-cap": "round", "line-join": "round" } as const;
    // 片方向だけの道で灰色の線が横からはみ出さないよう、元の道路を地色で消す。
    map.addLayer({ id: "snowBed", type: "line", source: "snow", layout, paint: { "line-color": color("--road-bed"), "line-width": snowBed } }, before);
    // 新しい道ほど明るくし、外側に半透明の帯を敷く。3時間を過ぎた道（colorClass 2 と 3）は同じ色で、帯を付けず細くする。
    // 先にすべての帯を敷き、隣の線を覆わせない。
    const recent = (index: number): ExpressionSpecification => ["==", ["get", "colorClass"], index];
    for (const index of [1, 0]) {
      map.addLayer({ id: `snow${index}glow`, type: "line", source: "snow", layout: bandLayout, filter: recent(index),
        paint: { "line-color": color(`--snow${index}`), "line-offset": snowBandOffset, "line-width": snowBand, "line-opacity": bandOpacity } }, before);
    }
    map.addLayer({ id: "snow2", type: "line", source: "snow", layout, filter: [">=", ["get", "colorClass"], 2],
      paint: { "line-color": color("--snow2"), "line-offset": snowOffset, "line-width": snowOldWidth } }, before);
    for (const index of [1, 0]) {
      map.addLayer({ id: `snow${index}`, type: "line", source: "snow", layout, filter: recent(index),
        paint: { "line-color": color(`--snow${index}`), "line-offset": snowOffset, "line-width": snowWidth } }, before);
    }
    // 作業中は線と帯を滑らかに点滅させる。消えた瞬間に見失わないよう、線は淡い色までしか落とさない。
    // 流れる動きは車両の位置と誤解されるため使わない。
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      map.setPaintProperty("snow0", "line-color-transition", { duration: 1000 });
      map.setPaintProperty("snow0glow", "line-opacity-transition", { duration: 1000 });
      let on = true;
      const blink = setInterval(() => {
        if (delayed && on) return;
        on = delayed || !on;
        map.setPaintProperty("snow0", "line-color", color(on ? "--snow0" : "--snow0-soft"));
        map.setPaintProperty("snow0glow", "line-opacity", on ? bandOpacity : 0);
      }, 1000);
      map.once("remove", () => clearInterval(blink));
    }
    addDirections(map, before);
    map.addLayer({
      id: "times", type: "symbol", source: "snow", minzoom: 11.5,
      layout: {
        "symbol-placement": "line", "symbol-spacing": 180, "symbol-sort-key": ["get", "colorClass"],
        "text-field": timeLabel(),
        "text-font": ["Noto Sans Regular"], "text-size": 13, "text-offset": [0, -1.4], "text-max-angle": 22,
      },
      paint: {
        "text-color": color("--ink"),
        "text-halo-color": color("--paper"), "text-halo-width": 2,
      },
    });
    map.addImage("closedMark", closedImage(), { pixelRatio: 3 });
    addClosures(map, closures, before);
    routeReady = true;
    drawRoads();
    container.dataset.ready = "";
    map.on("click", event => {
      const { x, y } = event.point;
      const layers = ["closedMark", "closedOutline", "snow0", "snow1", "snow2"];
      // 広いタップ判定で対向側の新しい実績が常に選ばれるのを防ぐ。
      const hit = map.queryRenderedFeatures(event.point, { layers })[0]
        ?? map.queryRenderedFeatures([[x - 3, y - 3], [x + 3, y + 3]], { layers })[0]
        ?? map.queryRenderedFeatures([[x - 10, y - 10], [x + 10, y + 10]], { layers })[0];
      if (!hit) {
        // 詳細と吹き出しを先に閉じる。選択路線そのものを押しても解除しない。
        if (selection && !chosen && !popup.isOpen() &&
            !map.queryRenderedFeatures([[x - 10, y - 10], [x + 10, y + 10]], { layers: ["route"] }).length) {
          return exitRoute();
        }
        choose("");
        origin = null;
        reportView();
        // 線のない道を押したとき、情報がないのか対象外なのかを言葉で答える。
        const road = map.queryRenderedFeatures([[x - 6, y - 6], [x + 6, y + 6]]).find(f => f.sourceLayer === "transportation" && /^(motorway|trunk|primary|secondary|tertiary|minor)/.test(f.properties.class));
        if (!road) return;
        if (road.properties.class === "trunk" || (road.properties.class === "motorway" && road.properties.toll === undefined)) {
          show(event.lngLat, "9時間以内の除雪情報なし", "none", "除雪されていないとは限りません");
        } else show(event.lngLat, "除雪情報の対象外の道", "none", "除雪情報は国道と一部の高速道路だけです");
        return;
      }
      const { colorClass, ...road } = hit.properties;
      if (colorClass === undefined) {
        origin ??= { center: map.getCenter(), zoom: map.getZoom() };
        return choose(closureKey(road as Closure["properties"]), event.lngLat);
      }
      choose("");
      origin = null;
      reportView();
      showSnow(event.lngLat, colorClass);
    });
    for (const id of ["closedMark", "closedOutline", "snow0", "snow1", "snow2"]) {
      map.on("mouseenter", id, () => { map.getCanvas().style.cursor = "pointer"; });
      map.on("mouseleave", id, () => { map.getCanvas().style.cursor = ""; });
    }
  });
  function reportView() {
    const { width, top, bottom } = visible();
    const northWest = map.unproject([0, top]), southEast = map.unproject([width, bottom]);
    const { lng, lat } = map.unproject([width / 2, (top + bottom) / 2]);
    onView({ west: northWest.lng, south: southEast.lat, east: southEast.lng, north: northWest.lat, center: [lng, lat], zoom: map.getZoom() });
  }
  reportView();
  map.on("dragstart", onDrag);
  // 通行止めを見ている間に手で動かしたら、閉じても元の範囲へは戻さない。
  map.on("movestart", event => {
    if ("visiting" in event) return;
    origin = null;
    chosenAt = null;
    if (event.originalEvent) previous = null;
  });
  map.on("moveend", event => {
    if ("visiting" in event) return;
    reportView();
    const { lng, lat } = map.getCenter();
    if (selection) return;
    try { localStorage.setItem(viewKey, JSON.stringify([lng, lat, map.getZoom()])); } catch { /* 保存は任意 */ }
  });
  const padding = () => {
    const wide = container.clientWidth > 600;
    return { top: inset.top + (wide ? 64 : 32), right: wide ? 88 : 64, bottom: inset.bottom + (wide ? 64 : 32), left: wide ? 64 : 32 };
  };

  function point(road: VisibleRoad) {
    const bounds = new LngLatBounds();
    for (const { properties, geometry } of closures) if (closureKey(properties) === road.key) extend(bounds, geometry);
    // 位置を照合できていない規制は、説明だけを出す。
    if (bounds.isEmpty()) return choose(road.key);
    origin ??= { center: map.getCenter(), zoom: map.getZoom() };
    choose(road.key);
    // 説明が開いてパネルの高さが決まってから寄る。
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (chosen !== road.key || !origin) return;
      map.fitBounds(bounds, { padding: padding(), maxZoom: 10.5, linear: true, duration: 700 }, { visiting: true });
    }));
  }

  function back() {
    const to = origin;
    origin = null;
    choose("");
    if (to) map.easeTo({ ...to, duration: 700 }, { visiting: true }).once("moveend", reportView);
    else reportView();
  }

  function goTo({ name, at }: Place) {
    choose("");
    origin = null;
    // 路線を表示中に場所を選んだら、路線を検索する前の範囲へは戻さない。
    previous = null;
    map.flyTo({ center: at, zoom: placeZoom(name), offset: offset(), duration: 900 });
  }

  // いちばん新しい除雪の場所を見せる。縮尺は変えない。
  function spot(at: [number, number], colorClass: number) {
    choose("");
    origin = null;
    showSnow(at, colorClass);
    map.easeTo({ center: at, offset: offset(), duration: 700 });
  }

  const hokkaido = new LngLatBounds([139.4, 41.4], [145.8, 45.5]);
  const wholePadding = () => ({ ...padding(), left: 16, right: 16 });

  // 「全道」と同じ余白で計算する。路線検索時は操作ボタンの分も確保する。
  function updateMinZoom() {
    const wholeZoom = map.cameraForBounds(hokkaido, { padding: wholePadding() })?.zoom;
    if (wholeZoom === undefined || !Number.isFinite(wholeZoom)) return;
    const routeZoom = selection && map.cameraForBounds(routeBounds(selection.route), { padding: padding() })?.zoom;
    const min = Math.max(0, Math.min(wholeZoom, routeZoom ?? wholeZoom) - 0.5);
    if (Math.abs(map.getMinZoom() - min) > 0.0001) map.setMinZoom(min);
  }
  map.on("resize", updateMinZoom);

  function overview() {
    popup.remove();
    if (selection) return void map.fitBounds(routeBounds(selection.route), { padding: padding(), maxZoom: 13, duration: 500 });
    map.fitBounds(hokkaido, { padding: wholePadding(), duration: 700 });
  }
  return { updateRoads, exitRoute, point, back, goTo, spot, setInset, remove: () => map.remove() };
}
