import { LngLatBounds, type GeoJSONSource, type Map } from "maplibre-gl";
import type { Segment } from "../hkd/parse";
import type { Closure } from "../closures";
import { onRoute, type Route } from "./search";

export type Selection = { route: Route; snow: Segment[] };

export function addRouteLayer(map: Map, before?: string) {
  // 地名を上に残し、背景の道路と地形だけを薄くする。
  map.addLayer({ id: "route-veil", type: "background", paint: {
    "background-color": getComputedStyle(map.getContainer()).getPropertyValue("--canvas").trim(),
    "background-opacity": 0,
  } }, before);
  map.addSource("route", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  map.addLayer({
    id: "route", source: "route", type: "line",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": getComputedStyle(map.getContainer()).getPropertyValue("--route").trim(),
      "line-width": ["interpolate", ["linear"], ["zoom"], 5, 2, 10, 3.5, 16, 7],
    },
  }, before);
}

export function displayRoute(map: Map, selection: Selection | null, all: Segment[], closures: Closure[]) {
  const key = selection?.route.key;
  map.setPaintProperty("route-veil", "background-opacity", key ? 0.56 : 0);
  for (const layer of map.getStyle().layers) {
    if (layer.type === "symbol" && layer.id.includes("shield")) {
      map.setLayoutProperty(layer.id, "visibility", key ? "none" : "visible");
    }
  }
  const names = key ? closures.filter(f => onRoute(f.properties.name, key)).map(f => f.properties.name) : [];
  for (const id of ["closedOutline", "closedLine", "closedText", "closedMark"]) {
    map.setFilter(id, key ? ["in", ["get", "name"], ["literal", names]] : null);
  }
  const lines = selection?.route.lines ?? [];
  map.getSource<GeoJSONSource>("route")!.setData({ type: "FeatureCollection", features: lines.length ? [{
    type: "Feature", properties: {}, geometry: { type: "MultiLineString", coordinates: lines },
  }] : [] });
  for (const source of ["snow", "snowGlow"]) {
    map.getSource<GeoJSONSource>(source)?.setData({ type: "FeatureCollection", features: selection?.snow ?? all });
  }
}

export function routeBounds(route: Route) {
  const bounds = new LngLatBounds();
  for (const line of route.lines) for (const [x, y] of line) bounds.extend([x, y]);
  return bounds;
}
