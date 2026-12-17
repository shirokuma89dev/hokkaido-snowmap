import { useEffect, useRef } from "react";

// スマホのパネルを、要点の部分をつまんで上下に動かす。押すだけでも開閉できるよう、ボタンの操作は奪わない。
export function useSheet(expanded: boolean, setExpanded: (open: boolean) => void) {
  const panel = useRef<HTMLElement>(null);
  const latest = useRef(expanded);
  latest.current = expanded;
  useEffect(() => {
    const element = panel.current!;
    let from: { y: number; at: number; moved: boolean } | null = null;
    const follow = (dy: number | null) => {
      element.toggleAttribute("data-dragging", dy !== null);
      element.style.setProperty("--drag", `${dy ?? 0}px`);
    };
    const down = (event: PointerEvent) => {
      from = event.isPrimary && !matchMedia("(min-width: 760px)").matches && (event.target as Element).closest(".peek")
        ? { y: event.clientY, at: event.timeStamp, moved: false } : null;
    };
    // 速く動かすと指がパネルの外へ出るため、window で受ける。
    const move = (event: PointerEvent) => {
      if (!from || !event.buttons || !event.isPrimary) return;
      const dy = event.clientY - from.y;
      if (!from.moved && Math.abs(dy) < 6) return;
      from.moved = true;
      // 行き止まりの向きには、少しだけ付いてくる。
      follow(latest.current === dy > 0 ? dy : dy / 5);
    };
    const up = (event: PointerEvent) => {
      // 押しただけのときも忘れる。残すと、次に地図を動かしたときにパネルまで動く。
      if (!from?.moved) { from = null; return; }
      const dy = event.clientY - from.y, quick = Math.abs(dy) / (event.timeStamp - from.at) > 0.4;
      follow(null);
      if (event.type === "pointerup" && Math.abs(dy) > (quick ? 12 : 60)) setExpanded(dy < 0);
      setTimeout(() => { from = null; });
    };
    // 動かした直後の click は、ボタンを押したことにしない。
    const click = (event: MouseEvent) => { if (from?.moved) { event.stopPropagation(); event.preventDefault(); } };
    const listen = new AbortController(), { signal } = listen;
    element.addEventListener("pointerdown", down, { signal });
    element.addEventListener("click", click, { signal, capture: true });
    addEventListener("pointermove", move, { signal });
    addEventListener("pointerup", up, { signal });
    addEventListener("pointercancel", up, { signal });
    return () => listen.abort();
  }, [setExpanded]);
  return panel;
}
