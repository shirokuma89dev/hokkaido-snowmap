import type { Feature, LineString, MultiLineString, Position } from "geojson";

// 画面上でこの間隔（CSS px）に点を打ち直し、隣の点との平均を繰り返して角を丸める。
const step = 1.5;
const passes = 8;
// これ以上拡大したら角を丸めずに描く。
export const exactZoom = 13;

function smoothLine(line: Position[], zoom: number): Position[] {
  const px = 512 * 2 ** zoom / 360;
  const squash = Math.cos(line[0][1] * Math.PI / 180);
  const distance = (a: Position, b: Position) => Math.hypot(a[0] - b[0], (a[1] - b[1]) / squash) * px;
  const ends = [0];
  for (let i = 1; i < line.length; i++) ends.push(ends[i - 1] + distance(line[i - 1], line[i]));
  const total = ends[ends.length - 1];
  const count = Math.round(total / step);
  if (count < 2) return [line[0], line[line.length - 1]];

  let points: Position[] = [];
  for (let i = 0, at = 1; i <= count; i++) {
    const target = total * i / count;
    while (at < line.length - 1 && ends[at] < target) at++;
    const t = (target - ends[at - 1]) / (ends[at] - ends[at - 1] || 1);
    points.push([0, 1].map(k => line[at - 1][k] + (line[at][k] - line[at - 1][k]) * t));
  }
  // 両端は動かさない。隣の区間とのつなぎ目が離れるため。
  for (let n = 0; n < passes; n++) {
    points = points.map((p, i) => i === 0 || i === count ? p
      : [0, 1].map(k => (points[i - 1][k] + 2 * p[k] + points[i + 1][k]) / 4));
  }
  return points;
}

// 公式の通行止めは1か所が何本にも分かれている。端が一致する線をつなぎ、つなぎ目の角も丸める。
function joinLines(lines: Position[][]): Position[][] {
  const joined: Position[][] = [];
  for (const line of lines) {
    const last = joined[joined.length - 1], end = last?.[last.length - 1];
    if (end && end[0] === line[0][0] && end[1] === line[0][1]) last.push(...line.slice(1));
    else joined.push([...line]);
  }
  return joined;
}

// 描画用の形だけを変える。元の区間データは変えない。
export function smooth<T extends Feature<LineString | MultiLineString, object>>(features: T[], zoom: number): T[] {
  const draw = (line: Position[]) => zoom < exactZoom ? smoothLine(line, zoom) : line;
  return features.map(feature => ({ ...feature, geometry: feature.geometry.type === "LineString"
    ? { type: "LineString", coordinates: draw(feature.geometry.coordinates) }
    : { type: "MultiLineString", coordinates: joinLines(feature.geometry.coordinates).map(draw) } }));
}
