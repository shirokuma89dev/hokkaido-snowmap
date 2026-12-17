import { Map, NavigationControl, GeolocateControl, Popup, LngLatBounds } from "maplibre-gl";
import type { FilterSpecification, StyleSpecification } from "maplibre-gl";
import { showClosures, type Closure } from "./closures";
import { type Segment } from "./hkd/parse";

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

export function localize(style: StyleSpecification, dark = false) {
  for (const layer of style.layers) {
    if (!dark && layer.type === "background") layer.paint = { "background-color": "#f3f6f9" };
    if (!dark && layer.type === "line" && /^(road|bridge|tunnel)/.test(layer.id)) {
      layer.paint = { ...layer.paint, "line-color": layer.id.includes("casing") ? "#bac8d5" : "#fff" };
    }
    if (dark && layer.type === "background") layer.paint = { "background-color": "#151d29" };
    if (dark && layer.type === "line") {
      layer.paint = { ...layer.paint, "line-color": layer.id.includes("casing") ? "#1d2838" : "#405069" };
    }
    if (dark && layer.type === "fill") {
      const color = layer.id === "water" ? "#0a1422" : layer.id === "building" ? "#283546" : "#1e2a38";
      layer.paint = { "fill-color": color };
    } else if (layer.type === "fill") {
      if (layer.id === "water") layer.paint = { "fill-color": "#d5e4ef" };
      else if (layer.id === "building") layer.paint = { "fill-color": "#e0e3e5" };
      else if (/^(landuse|landcover|park)/.test(layer.id)) {
        layer.paint = { ...layer.paint, "fill-opacity": 0.28 };
      }
    }
    if (layer.type !== "symbol" || !layer.layout) continue;
    if (layer.id.startsWith("label_city")) {
      layer.paint = { ...layer.paint, "text-color": "#1c3148", "text-halo-color": "#fff", "text-halo-width": 2 };
      layer.layout["text-variable-anchor"] = ["bottom", "right", "left", "top"];
      layer.layout["text-radial-offset"] = 0.45;
      delete layer.layout["text-offset"];
    }
    if (layer.id.startsWith("poi_r")) layer.layout.visibility = "none";
    if (dark) layer.paint = { ...layer.paint, "text-color": "#c3d0e3", "text-halo-color": "#121b28" };
    const field = layer.layout["text-field"];
    if (field && JSON.stringify(field).includes('"name:latin"')) {
      layer.layout["text-field"] = ["coalesce", ["get", "name:ja"], ["get", "name"], ["get", "name:latin"]];
    }
  }
  return style;
}

export function createMap(container: HTMLElement, features: Segment[], closures: Closure[], onError: () => void) {
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  const colors = getComputedStyle(container);
  const snow = [0, 1, 2, 3].map(i => colors.getPropertyValue("--snow" + i).trim());
  const map = new Map({ container, ...initialView(), minZoom: 4, maxZoom: 18 });
  map.on("error", onError);
  map.addControl(new NavigationControl());
  map.addControl(new GeolocateControl({}));
  map.setStyle("https://tiles.openfreemap.org/styles/liberty", {
    localIdeographFontFamily: '"Hiragino Sans", "Noto Sans JP", sans-serif',
    transformStyle: (_, style) => localize(style, dark),
  });

  const popup = new Popup();
  const layers = ["casing", "segments", "times"];
  let filter: FilterSpecification | null = null;
  function setVisible(active: boolean[]) {
    const codes = active.flatMap((visible, index) => visible ? [index] : []);
    filter = ["in", ["get", "colorClass"], ["literal", codes]];
    popup.remove();
    for (const id of layers) if (map.getLayer(id)) map.setFilter(id, filter);
  }

  let winter = false;
  map.once("load", () => {
    map.addSource("snow", { type: "geojson", generateId: true, data: { type: "FeatureCollection", features } });
    const before = map.getStyle().layers.find(layer => layer.type === "symbol" && layer.layout?.["text-field"])?.id;
    const line = { type: "line", source: "snow", layout: { "line-cap": "round", "line-join": "round" } } as const;
    map.addLayer({ ...line, id: "casing", paint: {
      "line-color": dark ? "#101b29" : "#fff", "line-width": ["interpolate", ["linear"], ["zoom"], 8, 7, 15, 13],
    } }, before);
    map.addLayer({ ...line, id: "segments", paint: {
      "line-color": ["match", ["get", "colorClass"], 0, snow[0], 1, snow[1], 2, snow[2], snow[3]], "line-width": ["interpolate", ["linear"], ["zoom"], 8, 4, 15, 9],
    } }, before);
    map.addLayer({
      id: "times", type: "symbol", source: "snow", minzoom: 10,
      layout: {
        "symbol-placement": "line", "symbol-spacing": 340,
        "text-field": ["case", ["==", ["get", "colorClass"], 0], "作業中", ["get", "label"]],
        "text-font": ["Noto Sans Regular"], "text-size": 13, "text-offset": [0, -1.1],
      },
      paint: { "text-color": "#142a40", "text-halo-color": "#fff", "text-halo-width": 2 },
    });
    if (filter) for (const id of layers) map.setFilter(id, filter);
    showClosures(map, closures, winter);
    map.on("click", event => {
      const { x, y } = event.point;
      const [hit] = map.queryRenderedFeatures([[x - 8, y - 8], [x + 8, y + 8]], { layers: ["closedEdge", "closed", "segments"] });
      if (hit) popup.setLngLat(event.lngLat).setText(hit.properties.label).addTo(map);
    });
  });
  map.on("moveend", () => {
    const { lng, lat } = map.getCenter();
    try { localStorage.setItem(viewKey, JSON.stringify([lng, lat, map.getZoom()])); } catch { /* 保存は任意 */ }
  });
  function setWinter(value: boolean, refresh: () => void) {
    winter = value;
    popup.remove();
    map.once("idle", refresh);
    if (map.getLayer("closed")) showClosures(map, closures, winter);
  }

  function nearby() {
    if (!map.getLayer("closed")) return [];
    const ids = new Set(map.queryRenderedFeatures({ layers: ["closed"] }).map(f => f.id));
    return Array.from(ids, id => closures[Number(id)]);
  }

  function focus(closure: Closure) {
    const { point, label } = closure.properties;
    map.easeTo({ center: point, zoom: 12 });
    popup.setLngLat(point).setText(label).addTo(map);
  }

  function overview() {
    const bounds = new LngLatBounds();
    for (const { geometry } of features) {
      const lines = geometry.type === "LineString" ? [geometry.coordinates] : geometry.coordinates;
      for (const line of lines) {
        for (const [lon, lat] of line) bounds.extend([lon, lat]);
      }
    }
    const padding = container.clientWidth >= 760
      ? { left: 396, top: 40, right: 64, bottom: 40 } : 32;
    if (!bounds.isEmpty()) map.fitBounds(bounds, { padding, maxZoom: 13 });
  }
  return { overview, setWinter, nearby, focus, setVisible, remove: () => map.remove() };
}
