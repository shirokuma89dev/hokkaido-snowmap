import type { Feature, LineString, MultiLineString } from "geojson";
import type { Map, ExpressionSpecification } from "maplibre-gl";
import { bandLayout } from "./hkd/strokes.ts";

// 公式一覧と照合できなかった規制には、場所・理由・解除予定がない。until の null は解除予定の日付なし。
export type Details = { place?: string; from?: string; to?: string; reason?: string; until?: string | null };
export type Closure = Feature<LineString | MultiLineString, Details & {
  id: string;
  name: string;
  label: string;
  kind: "winter" | "regular" | "unknown";
  point: [number, number];
}>;

export type View = { west: number; south: number; east: number; north: number; center: [number, number] };
export type VisibleRoad = Details & { key: string; name: string; label: string; note: string; winter: boolean; at: [number, number] };

export const closureKey = ({ label, place, reason, until }: Pick<Closure["properties"], "label" | "place" | "reason" | "until">) =>
  [label, place, reason, until ?? ""].join("|");

// 範囲内に頂点がある規制を路線と場所ごとにまとめ、冬期以外、中心に近い順に並べる。
export function closuresInView(closures: Closure[], view: View): VisibleRoad[] {
  const roads = new globalThis.Map<string, VisibleRoad & { distance: number }>();
  const scale = Math.cos(view.center[1] * Math.PI / 180);
  for (const { geometry, properties } of closures) {
    const { name, label, kind, place, from, to, reason, until } = properties;
    const key = closureKey(properties);
    const lines = geometry.type === "LineString" ? [geometry.coordinates] : geometry.coordinates;
    for (const [lon, lat] of lines.flat()) {
      if (lon < view.west || lon > view.east || lat < view.south || lat > view.north) continue;
      const distance = Math.hypot((lon - view.center[0]) * scale, lat - view.center[1]);
      if (distance >= (roads.get(key)?.distance ?? Infinity)) continue;
      const note = label.slice(name.length).trim();
      roads.set(key, { key, place, from, to, reason, until, name, label, note: note === "通行止め" ? "" : note, winter: kind === "winter", at: [lon, lat], distance });
    }
  }
  return [...roads.values()].sort((a, b) => Number(a.winter) - Number(b.winter) || a.distance - b.distance);
}

export function addClosures(map: Map, features: Closure[], before?: string) {
  map.addSource("closures", { type: "geojson", tolerance: 0, data: { type: "FeatureCollection", features } });
  const css = getComputedStyle(map.getContainer());
  const color = (name: string) => css.getPropertyValue(name).trim();
  const width = (scale: number): ExpressionSpecification =>
    ["interpolate", ["linear"], ["zoom"], 5, 1.6 * scale, 9, 3.2 * scale, 14, 6.5 * scale];
  const layout = { "line-cap": "round", "line-join": "round" } as const;
  // 暗い線は地色に沈みやすいため、帯は除雪の線より濃くする。
  map.addLayer({ id: "closedGlow", type: "line", source: "closures", layout: bandLayout,
    paint: { "line-color": color("--closed-band"), "line-width": width(2.8), "line-opacity": 0.65 } }, before);
  map.addLayer({ id: "closedLine", type: "line", source: "closures", layout, paint: { "line-color": color("--closed-line"), "line-width": width(1.1) } }, before);
  map.addLayer({ id: "closedText", type: "symbol", source: "closures", minzoom: 10,
    layout: {
      "symbol-placement": "line", "text-field": ["get", "label"],
      "text-font": ["Noto Sans Regular"], "text-size": 13, "text-offset": [0, -1.3],
    },
    paint: { "text-color": color("--ink"), "text-halo-color": color("--paper"), "text-halo-width": 2 } });
  // 毎年決まって閉じる冬期の道には印を置かない。数が多く、ほかの通行止めが埋もれる。
  const marks = new globalThis.Map(features.filter(({ properties }) => properties.kind !== "winter").map(({ properties }) => [closureKey(properties), { type: "Feature" as const, properties, geometry: { type: "Point" as const, coordinates: properties.point } }]));
  map.addSource("closedMarks", { type: "geojson", data: { type: "FeatureCollection", features: [...marks.values()] } });
  // 線が短くても通行止めと分かるよう、標識と同じ印を置く。画像は map.ts で用意する。
  map.addLayer({ id: "closedMark", type: "symbol", source: "closedMarks", layout: {
    "icon-image": "closedMark", "icon-allow-overlap": true,
    "icon-size": ["interpolate", ["linear"], ["zoom"], 6, 0.7, 9, 1],
  } });
}
