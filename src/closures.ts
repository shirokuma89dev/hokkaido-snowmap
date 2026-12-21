import type { Feature, LineString, MultiLineString } from "geojson";
import type { Map, ExpressionSpecification } from "maplibre-gl";

// 公式一覧と照合できなかった規制には、場所・理由・解除予定がない。until の null は解除予定の日付なし。
export type Details = { place?: string; from?: string; to?: string; reason?: string; until?: string | null };
export type Closure = Feature<LineString | MultiLineString, Details & {
  id: string;
  name: string;
  label: string;
  kind: "winter" | "regular" | "unknown";
  point: [number, number];
}>;

export type View = { west: number; south: number; east: number; north: number; center: [number, number]; zoom: number };
export type VisibleRoad = Details & { key: string; name: string; label: string; note: string; winter: boolean; at: [number, number] | null };

export const closureKey = ({ label, place, reason, until }: Pick<Closure["properties"], "label" | "place" | "reason" | "until">) =>
  [label, place, reason, until ?? ""].join("|");

// 拡大すると頂点が画面の外に出ることがあるため、点ではなく辺が範囲にかかるかを見る。
export function crosses([ax, ay]: number[], [bx, by]: number[], view: Pick<View, "west" | "south" | "east" | "north">) {
  return Math.min(ax, bx) <= view.east && Math.max(ax, bx) >= view.west && Math.min(ay, by) <= view.north && Math.max(ay, by) >= view.south;
}

// 範囲内を通る規制を路線と場所ごとにまとめ、冬期以外、中心に近い順に並べる。
export function closuresInView(closures: Closure[], view: View): VisibleRoad[] {
  const roads = new globalThis.Map<string, VisibleRoad & { distance: number }>();
  const scale = Math.cos(view.center[1] * Math.PI / 180);
  for (const { geometry, properties } of closures) {
    const { name, label, kind, place, from, to, reason, until } = properties;
    const key = closureKey(properties);
    const lines = geometry.type === "LineString" ? [geometry.coordinates] : geometry.coordinates;
    if (!lines.some(line => line.some((p, i) => crosses(line[Math.max(0, i - 1)], p, view)))) continue;
    for (const [lon, lat] of lines.flat()) {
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
  // 選んだ規制だけ、赤い縁を外へ薄く広げる。縁が半透明なので、墨色を下に敷くと縁まで黒ずむ。対象は map.ts で切り替える。
  map.addLayer({ id: "closedFocus", type: "line", source: "closures", layout, filter: ["in", ["get", "id"], ["literal", []]],
    paint: { "line-color": color("--closed-outline"), "line-width": width(3), "line-opacity": 0.6 } }, before);
  // 端も丸く回り込ませ、始点と終点が分かるようにする。
  for (const [id, name, scale] of [["closedOutline", "--closed-outline", 2], ["closedLine", "--closed-line", 1.1]] as const) {
    map.addLayer({ id, type: "line", source: "closures", layout, paint: { "line-color": color(name), "line-width": width(scale) } }, before);
  }
  map.addLayer({ id: "closedText", type: "symbol", source: "closures", minzoom: 10,
    layout: {
      "symbol-placement": "line", "text-field": ["get", "label"],
      "text-font": ["Noto Sans Regular"], "text-size": 13, "text-offset": [0, -1.3],
    },
    paint: { "text-color": color("--ink"), "text-halo-color": color("--paper"), "text-halo-width": 2 } });
  map.addSource("closedMarks", { type: "geojson", data: closureMarks(features) });
  // 線が短くても通行止めと分かるよう、標識と同じ印を置く。画像は map.ts で用意する。
  map.addLayer({ id: "closedMark", type: "symbol", source: "closedMarks", minzoom: 6, layout: {
    "icon-image": "closedMark", "icon-padding": 1,
    "icon-size": ["interpolate", ["linear"], ["zoom"], 6, 0.7, 9, 1],
  } });
}

export function closureMarks(features: Closure[]) {
  // 毎年決まって閉じる冬期の道には印を置かない。数が多く、ほかの通行止めが埋もれる。
  const marks = new globalThis.Map(features.filter(({ properties }) => properties.kind !== "winter").map(({ properties }) => [closureKey(properties), { type: "Feature" as const, properties, geometry: { type: "Point" as const, coordinates: properties.point } }]));
  return { type: "FeatureCollection" as const, features: [...marks.values()] };
}
