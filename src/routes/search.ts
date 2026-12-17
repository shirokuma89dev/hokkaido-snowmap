import type { Position } from "geojson";
import type { Segment } from "../hkd/parse.ts";

export type Route = { key: string; name: string; lines: Position[][] };
export type Index = Record<string, string>;

export function candidates(index: Index, input: string) {
  const text = input.normalize("NFKC").replace(/\s/g, "").replace(/^r/i, "国道");
  const match = text.match(/^(国道|道道)?0*([1-9]\d{0,3})号?$/);
  // 番号でなければ「小樽定山渓線」のような路線名で探す。
  if (!match) return text.length < 2 ? [] : Object.keys(index).filter(key => index[key].includes(text));
  const [, kind, number] = match;
  return (kind ? [kind] : ["国道", "道道"]).map(prefix => prefix + number + "号")
    .filter(key => Object.hasOwn(index, key));
}

export function onRoute(name: string, key: string) {
  return name.normalize("NFKC").replace(/\s/g, "").startsWith(key);
}

// 除雪実績に路線番号はない。北海道中央付近の平面近似で、位置と向きが
// どちらも近い辺だけを抽出する。交差点を横切る道路は除く。
const project = ([x, y]: Position) => [x * 81000, y * 111000];
const cell = (m: number) => Math.floor(m / 200);
type Edge = { x: number; y: number; dx: number; dy: number; length: number };

function nearby(lines: Position[][]) {
  const grid = new Map<string, Edge[]>();
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const [x, y] = project(line[i - 1]);
      const [u, v] = project(line[i]);
      const length = Math.hypot(u - x, v - y);
      if (!length) continue;
      const edge = { x, y, dx: (u - x) / length, dy: (v - y) / length, length };
      for (let a = cell(Math.min(x, u) - 55); a <= cell(Math.max(x, u) + 55); a++) {
        for (let b = cell(Math.min(y, v) - 55); b <= cell(Math.max(y, v) + 55); b++) {
          const key = a + "," + b;
          const edges = grid.get(key) ?? [];
          edges.push(edge);
          grid.set(key, edges);
        }
      }
    }
  }
  return (start: Position, end: Position) => {
    const [a, b] = project(start);
    const [u, v] = project(end);
    const x = (a + u) / 2, y = (b + v) / 2;
    const length = Math.hypot(u - a, v - b);
    return grid.get(cell(x) + "," + cell(y))?.some(edge => {
      if (Math.abs((u-a)*edge.dx + (v-b)*edge.dy) < 0.9 * length) return false;
      const along = Math.min(edge.length, Math.max(0, (x-edge.x)*edge.dx + (y-edge.y)*edge.dy));
      return Math.hypot(x-edge.x-along*edge.dx, y-edge.y-along*edge.dy) <= 55;
    });
  };
}

export function routeSnow(route: Route, features: Segment[]): Segment[] {
  if (!route.key.startsWith("国道")) return [];
  const matches = nearby(route.lines);
  const result: Segment[] = [];
  for (const { properties, geometry } of features) {
    for (const line of geometry.type === "LineString" ? [geometry.coordinates] : geometry.coordinates) {
      let run: Position[] = [];
      for (let i = 1; i < line.length; i++) {
        if (!matches(line[i - 1], line[i])) { run = []; continue; }
        if (!run.length) {
          run = [line[i - 1]];
          result.push({ type: "Feature", properties, geometry: { type: "LineString", coordinates: run } });
        }
        run.push(line[i]);
      }
    }
  }
  return result;
}
