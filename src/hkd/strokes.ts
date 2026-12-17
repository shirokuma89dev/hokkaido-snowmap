import type { ExpressionSpecification } from "maplibre-gl";

// 各行はズームと実績線の幅（CSS px）。
const stops = [[4, 1.6], [8, 2.8], [10, 3.8], [11, 4.4], [12, 5.2], [13, 6.2], [14, 8], [16, 10]];
// 上下線のすき間。中心線に戻した形（center.ts）に当てるため、どのズームでも同じ幅になる。
export const gap = 2;

function pixels(value: (width: number) => unknown): ExpressionSpecification {
  return ["interpolate", ["linear"], ["zoom"], ...stops.flatMap(([z, width]) => [z, value(width)])] as ExpressionSpecification;
}

export const snowOffset = pixels(width => -(width + gap) / 2);
export const snowWidth = pixels(width => width);
export const snowOldWidth = pixels(width => width * 0.7);
// 半透明の帯は、折れ点や端で部品が重なると濃い筋になる。角は丸めず延ばしてつなぎ、端も重ねない。
export const bandLayout = { "line-cap": "butt", "line-join": "round", "line-round-limit": 4 } as const;
export const bandOpacity = 0.4;
// 半透明の帯。反対車線の位置にはみ出すと別の線に見えるため、内側の端を線にそろえ、外側にだけ出す。
const band = (width: number) => width * 1.45 + 2;
export const snowBand = pixels(band);
export const snowBandOffset = pixels(width => -(band(width) + gap) / 2);
// 下の道路の線を地色で消す幅。
export const snowBed = pixels(width => width * 0.8 + 1);

// 矢印の基準も元の中心線。実績線と同じ量だけ法線方向に移動する。
export const arrowOffset = pixels(width => ["literal", [0, -(width + gap) / 2]]);
