import type { Position } from "geojson";
import type { Segment } from "./parse.ts";

// 公式の線は、道路の中心から進行方向の左へ 0.00018 度ずらしてある（2026-12-18 の実データで、上下線の間隔がほぼ 0.00036 度）。
const shift = 0.00018;
// 約3m。
const near = 0.00003;

// 拡大しても上下線が離れすぎないよう、中心線に戻す。すき間は描画側で画面の幅に合わせて付け直す。
export function centerLine(line: Position[]): Position[] {
  const points = line.filter((p, i) => !i || p[0] !== line[i - 1][0] || p[1] !== line[i - 1][1]);
  if (points.length < 2) return line;
  // 進行方向の右を向く、長さ1の法線。
  const normals = points.slice(1).map((p, i) => {
    const [dx, dy] = [p[0] - points[i][0], p[1] - points[i][1]];
    const length = Math.hypot(dx, dy);
    return [dy / length, -dx / length];
  });
  const center = points.map(([x, y], i) => {
    const a = normals[Math.max(0, i - 1)], b = normals[Math.min(normals.length - 1, i)];
    // 急な折り返しでは角が遠くへ飛ぶため、延ばす量に上限を置く。
    const scale = shift / Math.max(0.5, 1 + a[0] * b[0] + a[1] * b[1]);
    return [x + (a[0] + b[0]) * scale, y + (a[1] + b[1]) * scale];
  });
  // 公式の角は小さな円弧で、中心に戻すと1点に潰れて向きが乱れる。両端を残し、近すぎる点を除く。
  const last = center[center.length - 1];
  const far = (a: Position, b: Position) => Math.hypot(a[0] - b[0], a[1] - b[1]) > near;
  const kept = [center[0]];
  for (const p of center.slice(1, -1)) if (far(p, kept[kept.length - 1]) && far(p, last)) kept.push(p);
  return [...kept, last];
}

export const centered = (features: Segment[]): Segment[] => features.map(feature => ({ ...feature,
  geometry: feature.geometry.type === "LineString"
    ? { type: "LineString", coordinates: centerLine(feature.geometry.coordinates) }
    : { type: "MultiLineString", coordinates: feature.geometry.coordinates.map(centerLine) } }));
