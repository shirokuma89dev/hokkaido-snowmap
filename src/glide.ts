import { useLayoutEffect, useRef } from "react";

// 一覧の行が増減・並べ替わるとき、元の位置から同じ曲線で動かす。
export function useGlide<T extends HTMLElement>() {
  const list = useRef<T>(null);
  const previous = useRef<{ height: number; tops: Map<string, number> } | null>(null);
  useLayoutEffect(() => {
    if (!list.current) return;
    const rows = [...list.current.children] as HTMLElement[];
    const next = { height: list.current.offsetHeight, tops: new Map(rows.map(row => [row.dataset.key!, row.offsetTop])) };
    const last = previous.current;
    previous.current = next;
    if (!last || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timing = { duration: 240, easing: "cubic-bezier(.2,.8,.2,1)" };
    for (const row of rows) {
      const from = last.tops.get(row.dataset.key!);
      if (from === undefined) row.animate([{ opacity: 0, transform: "translateY(-8px)" }, {}], timing);
      else if (from !== row.offsetTop) row.animate([{ transform: `translateY(${from - row.offsetTop}px)` }, {}], timing);
    }
    if (last.height !== next.height) {
      list.current.animate([{ height: `${last.height}px`, overflow: "clip" }, { height: `${next.height}px`, overflow: "clip" }], timing);
    }
  });
  return list;
}
