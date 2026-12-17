// 道路標識（国道は118、都道府県道は118の2、通行止めは301）と同じ輪郭と比率。一覧と地図で同じ形を使う。
export const signs = {
  national: {
    width: 454, height: 435, fill: "#17478c", rim: 13, text: 205,
    path: "M227 425C252 425 275 415.4 293 399.4C362 330.4 413 244.5 439.5 150.1C442.2 141.8 444 131.7 444 120.9C444 76 413.3 38.3 370 27.1C324 15.8 278 10 227 10C176 10 130 15.8 84 27.1C40.7 38.3 10 76 10 120.9C10 131.7 11.8 141.8 14.5 150.1C41 244.5 92 330.4 161 399.4C179 415.4 202 425 227 425Z",
  },
  prefectural: {
    width: 406, height: 361, fill: "#17478c", rim: 12, text: 181,
    path: "M393.5 164C399.7 174.1 399.7 186.9 393.5 197L313 338.4C307.2 348.4 296.4 354 284.8 354H121.2C109.6 354 98.8 348.4 93 338.4L12.5 197C6.3 186.9 6.3 174.1 12.5 164L93 22.6C98.8 12.6 109.6 7 121.2 7H284.8C296.4 7 307.2 12.6 313 22.6Z",
  },
  expressway: {
    width: 440, height: 300, fill: "#1c5f4a", rim: 16, text: 150,
    path: "M50 10H390A40 40 0 0 1 430 50V250A40 40 0 0 1 390 290H50A40 40 0 0 1 10 250V50A40 40 0 0 1 50 10Z",
  },
};
export type Sign = keyof typeof signs;

export const closedSign = { red: "#c62a33", ring: "M50 11A39 39 0 1 1 50 89A39 39 0 0 1 50 11Z", cross: "M17 31L83 69M83 31L17 69" };

function draw(width: number, height: number, scale: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  paint(ctx);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

// 地図に置く画像。どちらも表示の3倍の大きさで描く。
export function signImage(name: Sign) {
  const { width, height, path, fill, rim } = signs[name];
  return draw(width, height, 78 / width, ctx => {
    const shape = new Path2D(path);
    ctx.fillStyle = fill;
    ctx.fill(shape);
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = rim * 1.3;
    ctx.stroke(shape);
  });
}
export const closedImage = () => draw(100, 100, 0.6, ctx => {
  ctx.fillStyle = "#fff";
  ctx.arc(50, 50, 49, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = closedSign.red;
  ctx.lineWidth = 12;
  ctx.stroke(new Path2D(closedSign.ring));
  ctx.lineWidth = 10;
  ctx.stroke(new Path2D(closedSign.cross));
});
