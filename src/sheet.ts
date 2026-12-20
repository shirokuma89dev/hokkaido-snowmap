import { useEffect, useRef } from "react";

// スマホのパネルを、要点の部分をつまんで上下に動かす。押すだけでも開閉できるよう、ボタンの操作は奪わない。
// 段階は 0 = 見出しだけ（地図を広く見る）、1 = 要点まで、2 = 一覧まで。
export function useSheet(expanded: boolean, setExpanded: (open: boolean) => void, folded: boolean, setFolded: (folded: boolean) => void) {
  const panel = useRef<HTMLElement>(null);
  const latest = useRef(1);
  latest.current = expanded ? 2 : folded ? 0 : 1;
  useEffect(() => {
    const element = panel.current!;
    let from: { y: number; at: number; moved: boolean; list: boolean } | null = null;
    const follow = (dy: number | null) => {
      element.toggleAttribute("data-dragging", dy !== null);
      element.style.setProperty("--drag", `${dy ?? 0}px`);
    };
    const down = (event: PointerEvent) => {
      const target = event.target as Element, body = target.closest(".body");
      // 一覧が先頭にあるときは、そこから下へ引いてもパネルを閉じられる。
      const list = !!body && event.pointerType === "touch" && latest.current === 2 && body.scrollTop <= 0;
      from = event.isPrimary && !matchMedia("(min-width: 760px)").matches && (list || target.closest(".peek"))
        ? { y: event.clientY, at: event.timeStamp, moved: false, list } : null;
    };
    // 速く動かすと指がパネルの外へ出るため、window で受ける。
    const move = (event: PointerEvent) => {
      if (!from || !event.buttons || !event.isPrimary) return;
      const dy = event.clientY - from.y;
      // 一覧を上へ動かし始めたら、ふつうのスクロールに任せる。
      if (from.list && !from.moved && dy < 0) { from = null; return; }
      if (!from.moved && Math.abs(dy) < 6) return;
      from.moved = true;
      // 行き止まりの向きには、少しだけ付いてくる。
      follow((dy > 0 ? latest.current > 0 : latest.current < 2) ? dy : dy / 5);
    };
    // ブラウザのスクロールが始まると指の動きが届かなくなるため、パネルを引いている間は止める。
    const hold = (event: TouchEvent) => {
      if (from?.list && event.cancelable && (from.moved || event.touches[0].clientY > from.y)) event.preventDefault();
    };
    const up = (event: PointerEvent) => {
      // 押しただけのときも忘れる。残すと、次に地図を動かしたときにパネルまで動く。
      if (!from?.moved) { from = null; return; }
      const dy = event.clientY - from.y, quick = Math.abs(dy) / (event.timeStamp - from.at) > 0.4;
      follow(null);
      if (event.type === "pointerup" && Math.abs(dy) > (quick ? 12 : 60)) {
        const next = Math.min(2, Math.max(0, latest.current + (dy < 0 ? 1 : -1)));
        setExpanded(next === 2);
        setFolded(next === 0);
      }
      setTimeout(() => { from = null; });
    };
    // 動かした直後の click は、ボタンを押したことにしない。
    const click = (event: MouseEvent) => { if (from?.moved) { event.stopPropagation(); event.preventDefault(); } };
    const listen = new AbortController(), { signal } = listen;
    element.addEventListener("pointerdown", down, { signal });
    element.addEventListener("touchmove", hold, { signal, passive: false });
    element.addEventListener("click", click, { signal, capture: true });
    addEventListener("pointermove", move, { signal });
    addEventListener("pointerup", up, { signal });
    addEventListener("pointercancel", up, { signal });
    return () => listen.abort();
  }, [setExpanded, setFolded]);
  return panel;
}
