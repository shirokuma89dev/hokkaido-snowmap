import type { Feature, LineString, MultiLineString } from "geojson";
import type { Map, FilterSpecification } from "maplibre-gl";

export type Closure = Feature<LineString | MultiLineString, {
  name: string;
  label: string;
  kind: "winter" | "regular" | "unknown";
  point: [number, number];
}>;

export function showClosures(map: Map, features: Closure[], winter: boolean) {
  const filter: FilterSpecification | null = winter ? null : ["!=", ["get", "kind"], "winter"];
  if (!map.getSource("closures")) {
    map.addSource("closures", { type: "geojson", generateId: true, data: { type: "FeatureCollection", features } });
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 48;
    const ctx = canvas.getContext("2d")!;
    ctx.beginPath();
    ctx.arc(24, 24, 21, 0, Math.PI * 2);
    ctx.fillStyle = "#d51935";
    ctx.fill();
    ctx.strokeStyle = "white";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.fillStyle = "white";
    ctx.fillRect(11, 21, 26, 6);
    map.addImage("no-entry", ctx.getImageData(0, 0, 48, 48), { pixelRatio: 2 });
    map.addSource("closurePoints", { type: "geojson", data: {
      type: "FeatureCollection", features: features.map(({ properties }) => ({
        type: "Feature", properties, geometry: { type: "Point", coordinates: properties.point },
      })),
    } });
    map.addLayer({
      id: "closedEdge", type: "line", source: "closures",
      paint: { "line-color": "#fff", "line-width": 9 },
    });
    map.addLayer({
      id: "closed", type: "line", source: "closures",
      paint: {
        "line-color": "#d51935",
        "line-width": 5,
      },
    });
    map.addLayer({
      id: "stopSigns", type: "symbol", source: "closurePoints",
      layout: { "icon-image": "no-entry", "icon-allow-overlap": true, "icon-ignore-placement": true,
        "icon-size": ["interpolate", ["linear"], ["zoom"], 5, 0.72, 10, 1] },
    });
    map.addLayer({
      id: "closedText", type: "symbol", source: "closures", minzoom: 9,
      layout: {
        "symbol-placement": "line", "text-field": ["get", "label"],
        "text-font": ["Noto Sans Regular"], "text-size": 13,
      },
      paint: { "text-color": "#8b1130", "text-halo-color": "#fff", "text-halo-width": 2 },
    });
  }
  for (const id of ["closedEdge", "closed", "closedText", "stopSigns"]) map.setFilter(id, filter);
}
