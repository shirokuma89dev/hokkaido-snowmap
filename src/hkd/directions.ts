import type { Map } from "maplibre-gl";
import { arrowOffset } from "./strokes";

// 右向きを基準に MapLibre が線の接線に沿って回転する。
function chevron() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 32;
  const ctx = canvas.getContext("2d")!;
  ctx.scale(2, 2);
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(5.5, 4.5);
  ctx.lineTo(10, 8);
  ctx.lineTo(5.5, 11.5);
  ctx.strokeStyle = "#162d49";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.stroke();
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

export function addDirections(map: Map, before?: string) {
  map.addImage("snow-chevron", chevron(), { pixelRatio: 2 });
  map.addLayer({
    id: "snow-directions", type: "symbol", source: "snow", minzoom: 11,
    layout: {
      "symbol-placement": "line", "symbol-spacing": 128,
      "icon-image": "snow-chevron", "icon-offset": arrowOffset,
      "icon-rotation-alignment": "map", "icon-pitch-alignment": "map",
      // 西向きの矢印を文字のように自動反転させない。
      "icon-keep-upright": false, "icon-padding": 0,
      "icon-ignore-placement": true,
    },
  }, before);
}
