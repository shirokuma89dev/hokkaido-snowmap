import { crosses, type View } from "../closures.ts";
import { distance } from "../places/places.ts";
import type { Segment } from "./parse.ts";

export type Latest = { colorClass: number; at: [number, number] };

// 範囲内でいちばん新しい実績と、その中で中心にいちばん近い場所。1本もなければ null。
export function latest(features: Segment[], view: Omit<View, "zoom">, keep: (at: [number, number]) => boolean = () => true): Latest | null {
  let best: Latest | null = null, near = Infinity;
  for (const { properties: { colorClass }, geometry } of features) {
    if (best && colorClass > best.colorClass) continue;
    for (const line of geometry.type === "LineString" ? [geometry.coordinates] : geometry.coordinates) {
      for (let i = 0; i < line.length; i++) {
        if (!crosses(line[Math.max(0, i - 1)], line[i], view)) continue;
        const at: [number, number] = [line[i][0], line[i][1]], far = distance(at, view.center);
        if (best && colorClass === best.colorClass && far >= near) continue;
        if (!keep(at)) continue;
        best = { colorClass, at };
        near = far;
      }
    }
  }
  return best;
}
