import { addRouteLayer, displayRoute, routeBounds, type Selection } from "./routes/layer";
import { addDirections } from "./hkd/directions";
import { Map, AttributionControl, NavigationControl, GeolocateControl, Popup, LngLatBounds, type LngLatLike } from "maplibre-gl";
import type { ExpressionSpecification, GeoJSONSource, StyleSpecification } from "maplibre-gl";
import { addClosures, closureKey, type Closure, type View, type VisibleRoad } from "./closures";
import { exactZoom, smooth } from "./smooth";
import { centered } from "./hkd/center";
import { bandLayout, bandOpacity, snowBed, snowBand, snowGap, snowOffset, snowOldWidth, snowWidth } from "./hkd/strokes";
import { type Segment } from "./hkd/parse";
import { closedImage, signImage, signs, type Sign } from "./signs";

const viewKey = "snowmap.view";
function initialView() {
  try {
    const [lon, lat, zoom] = JSON.parse(localStorage.getItem(viewKey) ?? "[]");
    if ([lon, lat, zoom].every(Number.isFinite) && Math.abs(lat) <= 85 && Math.abs(lon) <= 180) {
      return { center: { lng: lon, lat }, zoom };
    }
  } catch { /* 保存領域が使えなくても地図は表示する。 */ }
  return { center: { lng: 141.3544, lat: 43.0618 }, zoom: 10 };
}

// 森の緑、水の青、市街地の灰で地形を見分けられるようにし、除雪と通行止めの線より目立たせない。
const light = { land: "#f1f4f6", far: "#e2eaed", water: "#b5d0e3", wood: "#e0e9ec", grass: "#e4ecec", town: "#e9edf1", building: "#d5d9de",
  road: "#ffffff", major: "#ffffff", casing: "#b3bcc5", cityText: "#10161c", townText: "#44505b", riverText: "#2d6787", halo: "#ffffff" };
const night = { land: "#28313b", far: "#263039", water: "#0c1a2a", wood: "#242e36", grass: "#27323a", town: "#303a45", building: "#3a4551",
  road: "#3b4753", major: "#536170", casing: "#1d252d", cityText: "#f4f7fa", townText: "#a3b0bd", riverText: "#6f8ba6", halo: "#161d25" };

// 公式の提供対象は開発局が管理する国道と高速道路。有料の高速道路は管理者を見分けられないため含めない。
const covered: ExpressionSpecification = ["any", ["==", ["get", "class"], "trunk"],
  ["all", ["==", ["get", "class"], "motorway"], ["!", ["has", "toll"]]]];

export function localize(style: StyleSpecification, noData: string, dark = false) {
  const color = dark ? night : light;
  for (const layer of style.layers) {
    if (layer.type === "raster") layer.layout = { visibility: "none" };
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
    }
    if (layer.type !== "symbol" || !layer.layout) continue;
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
      layer.layout["text-size"] = 10.5;
      layer.layout["text-offset"] = [0, -0.05];
      layer.layout["symbol-spacing"] = 420;
    }
    layer.paint = layer.id.includes("shield") ? { "text-color": "#fff" }
      : { ...layer.paint, "text-color": city ? color.cityText : layer.id.startsWith("water") ? color.riverText : color.townText,
        "text-halo-color": color.halo, "text-halo-width": 1.5 };
    const field = layer.layout["text-field"];
    if (field && JSON.stringify(field).includes('"name:latin"')) {
      layer.layout["text-field"] = ["coalesce", ["get", "name:ja"], ["get", "name"], ["get", "name:latin"]];
    }
  }
  return style;
}

function extend(bounds: LngLatBounds, { type, coordinates }: Segment["geometry"] | Closure["geometry"]) {
  for (const [lon, lat] of type === "LineString" ? coordinates : coordinates.flat()) bounds.extend([lon, lat]);
}

export function createMap(container: HTMLElement, features: Segment[], closures: Closure[],
  onView: (view: View) => void, onSelect: (key: string) => void, onError: () => void) {
  const css = getComputedStyle(container);
  const color = (name: string) => css.getPropertyValue(name).trim();
  const map = new Map({ container, ...initialView(), minZoom: 4, maxZoom: 18, attributionControl: false,
    dragRotate: false, touchPitch: false, locale: {
      "AttributionControl.ToggleAttribution": "出典と地図の見方",
      "NavigationControl.ZoomIn": "拡大", "NavigationControl.ZoomOut": "縮小",
      "GeolocateControl.FindMyLocation": "現在地を表示", "GeolocateControl.LocationNotAvailable": "現在地を取得できません",
    } });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.on("error", onError);
  map.on("styleimagemissing", ({ id }) => {
    if (id in signs) map.addImage(id, signImage(id as Sign), { pixelRatio: 3 });
  });
  map.addControl(new AttributionControl({
    compact: true,
    customAttribution: [
      '<a href="https://info-road.hdb.hkd.mlit.go.jp/snowplow/pc/top.html" target="_blank" rel="noopener">北海道開発局</a>（除雪）',
      '<a href="https://www.road-info-prvs.mlit.go.jp/roadinfo/pc/" target="_blank" rel="noopener">北海道地区道路情報</a>（通行止め）',
    ],
  }));
  // 最初から畳む。OpenStreetMap の表記は凡例の端に常に出している。
  const credit = container.querySelector(".maplibregl-ctrl-attrib")!;
  credit.classList.add("maplibregl-compact");
  credit.classList.remove("maplibregl-compact-show");
  credit.removeAttribute("open");
  const note = document.createElement("p");
  note.className = "map-note";
  note.textContent = "公開情報をもとに、除雪実績と通行止めを表示する非公式の地図です。除雪実績は国道等が対象で、検索時の路線との対応は推定です。";
  credit.querySelector("summary")?.after(note);
  map.addControl(new NavigationControl({ showCompass: false }), "bottom-right");
  map.addControl(new GeolocateControl({}), "bottom-right");
  if (features.length) map.addControl({
    onAdd() {
      const group = document.createElement("div");
      group.className = "maplibregl-ctrl maplibregl-ctrl-group";
      const button = document.createElement("button");
      button.textContent = "全体";
      button.title = "除雪した道をすべて表示";
      button.onclick = overview;
      group.append(button);
      return group;
    },
    onRemove() { /* 地図と一緒に取り除かれる。 */ },
  }, "bottom-right");
  map.setStyle("https://tiles.openfreemap.org/styles/liberty", {
    localIdeographFontFamily: '"Hiragino Sans", "Noto Sans JP", sans-serif',
    transformStyle: (_, style) => ({ ...localize(style, color("--no-data"), container.parentElement?.dataset.theme === "dark"),
      transition: { duration: matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 240, delay: 0 } }),
  });

  const popup = new Popup({ closeButton: false, closeOnClick: false, offset: 16, maxWidth: "280px" });
  // 一覧から道へ寄る前の表示範囲。寄っている間は一覧を入れ替えず、閉じたらここへ戻す。
  let origin: { center: LngLatLike; zoom: number } | null = null;
  let showing = false;
  popup.on("close", () => {
    if (showing) return;
    onSelect("");
    if (origin) { origin = null; reportView(); }
  });
  function show(at: LngLatLike, text: string, kind: string) {
    showing = true;
    popup.setLngLat(at).setText(text).addTo(map);
    showing = false;
    popup.getElement().dataset.kind = kind;
  }

  function showClosure(road: Pick<Closure["properties"], "label" | "place" | "reason" | "until">, at: LngLatLike) {
    show(at, road.label, "closed");
    onSelect(closureKey(road));
  }

  let routeReady = false;
  let selection: Selection | null = null;
  let previous: { center: LngLatLike; zoom: number } | null = null;
  // 角の丸め方はズームで変わるため、段階が変わったら形を作り直す。
  const shapeZoom = () => Math.min(exactZoom, Math.round(map.getZoom()));
  let shape = shapeZoom();
  function drawRoads() {
    shape = shapeZoom();
    displayRoute(map, selection && { ...selection, snow: smooth(centered(selection.snow), shape) }, smooth(centered(features), shape), closures);
    map.getSource<GeoJSONSource>("closures")!.setData({ type: "FeatureCollection", features: smooth(closures, shape) });
  }
  map.on("zoomend", () => { if (routeReady && shapeZoom() !== shape) drawRoads(); });
  function selectRoute(next: Selection | null) {
    if (!next && !selection) return;
    popup.remove();
    origin = null;
    if (next && !selection) previous = { center: map.getCenter(), zoom: map.getZoom() };
    selection = next;
    if (routeReady) drawRoads();
    map.resize();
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
        paint: { "line-color": color(`--snow${index}`), "line-offset": snowOffset, "line-width": snowBand, "line-opacity": bandOpacity } }, before);
    }
    map.addLayer({ id: "snowGap", type: "line", source: "snow", layout, paint: { "line-color": color("--road-bed"), "line-width": snowGap } }, before);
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
        on = !on;
        map.setPaintProperty("snow0", "line-color", color(on ? "--snow0" : "--snow0-soft"));
        map.setPaintProperty("snow0glow", "line-opacity", on ? bandOpacity : 0);
      }, 1000);
      map.once("remove", () => clearInterval(blink));
    }
    addDirections(map, before);
    map.addLayer({
      id: "times", type: "symbol", source: "snow", minzoom: 10,
      layout: {
        "symbol-placement": "line", "symbol-spacing": 180, "symbol-sort-key": ["get", "colorClass"],
        "text-field": ["case", ["==", ["get", "colorClass"], 0], "作業中", ["get", "label"]],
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
      const layers = ["closedMark", "closedGlow", "snow0", "snow1", "snow2"];
      // 広いタップ判定で対向側の新しい実績が常に選ばれるのを防ぐ。
      const hit = map.queryRenderedFeatures(event.point, { layers })[0]
        ?? map.queryRenderedFeatures([[x - 3, y - 3], [x + 3, y + 3]], { layers })[0]
        ?? map.queryRenderedFeatures([[x - 10, y - 10], [x + 10, y + 10]], { layers })[0];
      if (!hit) return void popup.remove();
      const { colorClass, ...road } = hit.properties;
      if (origin) { origin = null; reportView(); }
      if (colorClass === undefined) return showClosure(road as Closure["properties"], event.lngLat);
      onSelect("");
      show(event.lngLat, colorClass === 0 ? "除雪作業中" : `${road.label}${colorClass === 1 ? "" : "前"}に除雪`, `snow${Math.min(colorClass, 2)}`);
    });
  });
  function reportView() {
    const bounds = map.getBounds();
    const [west, south, east, north] = [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()];
    const { lng, lat } = map.getCenter();
    onView({ west, south, east, north, center: [lng, lat] });
  }
  reportView();
  // 一覧が開いて地図が縮んでも、選んだ場所を見える所に残す。
  map.on("resize", () => {
    const at = popup.isOpen() && popup.getLngLat();
    if (at && !map.getBounds().contains(at)) map.panTo(at, {}, { visiting: true });
  });
  map.on("movestart", event => { if (!("visiting" in event)) origin = null; });
  map.on("moveend", event => {
    if ("visiting" in event) return;
    reportView();
    const { lng, lat } = map.getCenter();
    if (selection) return;
    try { localStorage.setItem(viewKey, JSON.stringify([lng, lat, map.getZoom()])); } catch { /* 保存は任意 */ }
  });
  const padding = { top: 64, right: 80, bottom: 56, left: 48 };

  function point(road: VisibleRoad) {
    origin ??= { center: map.getCenter(), zoom: map.getZoom() };
    const bounds = new LngLatBounds();
    for (const { properties, geometry } of closures) {
      if (closureKey(properties) === road.key) extend(bounds, geometry);
    }
    // 名前は寄った画面の中央に近い点へ出し、操作ボタンの下に隠れないようにする。
    const center = bounds.getCenter();
    const points = closures.filter(({ properties }) => closureKey(properties) === road.key)
      .flatMap(({ geometry }) => geometry.type === "LineString" ? geometry.coordinates : geometry.coordinates.flat());
    const [lng, lat] = points.reduce((a, b) => Math.hypot(a[0] - center.lng, a[1] - center.lat) <= Math.hypot(b[0] - center.lng, b[1] - center.lat) ? a : b);
    showClosure(road, { lng, lat });
    map.fitBounds(bounds, { padding, maxZoom: 11.5, linear: true, duration: 700 }, { visiting: true });
  }

  function back() {
    const to = origin;
    origin = null;
    popup.remove();
    if (to) map.easeTo({ ...to, duration: 700 }, { visiting: true });
  }

  function overview() {
    if (selection) {
      map.fitBounds(routeBounds(selection.route), { padding, maxZoom: 13, duration: 500 });
      return;
    }
    const bounds = new LngLatBounds();
    for (const { geometry } of features) extend(bounds, geometry);
    if (!bounds.isEmpty()) map.fitBounds(bounds, { padding, maxZoom: 13 });
  }
  return { selectRoute, point, back, remove: () => map.remove() };
}
