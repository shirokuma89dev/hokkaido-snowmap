import type { StyleSpecification, ExpressionSpecification } from "maplibre-gl";
import type { Polygon } from "geojson";

// 背景の強弱を切り替えるため海上に置いた目安。行政界や道路の対象判定には使わない。
const focus: Polygon = {
  type: "Polygon",
  coordinates: [[
    [138.8, 41.3], [140.3, 41.3], [140.63, 41.58], [140.92, 41.63],
    [141.4, 41.55], [143.4, 41.65], [145.84, 42.8], [145.84, 43.41], [145.56, 43.51],
    [145.39, 43.61], [145.26, 43.98], [145.53, 44.4], [142.4, 45.68],
    [140.6, 45.68], [138.8, 43.1], [138.8, 41.3],
  ]],
};

// 北海道庁「北方四島位置図」の表記。座標はラベルの配置用。
const labels: [string, number, number, number][] = [
  ["国後島", 145.83, 44.11, 6], ["択捉島", 148.1, 45.1, 6],
  ["色丹島", 146.74, 43.8, 7], ["歯舞群島", 146.15, 43.51, 7],
  ["古釜布", 145.86, 44.03, 10], ["紗那", 147.88, 45.23, 10],
];

export function simplifyBackground(style: StyleSpecification, water: string, text: string) {
  for (const layer of style.layers) {
    if (layer.type === "line" && (layer["source-layer"] === "boundary" || layer.id === "park_outline")) {
      layer.layout = { visibility: "none" };
    }
    if (layer.type === "symbol") {
      layer.filter = layer.filter ? ["all", layer.filter as ExpressionSpecification, ["within", focus]] : ["within", focus];
    }
  }

  // 縮小・移動しても陸上に外枠が現れないよう、Web Mercatorの全域を覆う。
  const limit = 85.05112878;
  style.sources.surroundings = { type: "geojson", tolerance: 0, data: {
    type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [
      [[-180, -limit], [180, -limit], [180, limit], [-180, limit], [-180, -limit]],
      [...focus.coordinates[0]].reverse(),
    ] },
  } };
  // 海岸からはみ出す地名も、文字の途中で色が変わらないようにする。
  const firstLabel = style.layers.findIndex(layer => layer.type === "symbol" && layer.layout?.["text-field"]);
  style.layers.splice(firstLabel < 0 ? style.layers.length : firstLabel, 0, { id: "surroundings", type: "fill", source: "surroundings", paint: {
    "fill-color": water, "fill-opacity": 0.72, "fill-antialias": false,
  } });

  style.sources.islands = { type: "geojson", data: { type: "FeatureCollection",
    features: labels.map(([name, lng, lat, min]) => ({
      type: "Feature", properties: { name, min }, geometry: { type: "Point", coordinates: [lng, lat] },
    })),
  } };
  style.layers.push({ id: "island-names", type: "symbol", source: "islands", minzoom: 6,
    filter: [">=", ["zoom"], ["get", "min"]],
    layout: { "text-field": ["get", "name"], "text-font": ["Noto Sans Regular"], "text-size": 12 },
    paint: { "text-color": text, "text-halo-color": water, "text-halo-width": 1.5 },
  });
}
