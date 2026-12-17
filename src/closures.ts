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
    map.addSource("closures", { type: "geojson", generateId: true, tolerance: 0, data: { type: "FeatureCollection", features } });
    const line = { type: "line", source: "closures", layout: { "line-cap": "round", "line-join": "round" } } as const;
    map.addLayer({
      ...line, id: "closedEdge",
      paint: {
        "line-color": "#ff2542",
        "line-width": ["interpolate", ["linear"], ["zoom"], 5, 7, 14, 13],
      },
    });
    map.addLayer({
      ...line, id: "closed",
      paint: {
        "line-color": "#10131b",
        "line-width": ["interpolate", ["linear"], ["zoom"], 5, 3, 14, 7],
      },
    });
    map.addLayer({
      id: "closedText", type: "symbol", source: "closures", minzoom: 9,
      layout: {
        "symbol-placement": "line", "text-field": ["get", "label"],
        "text-font": ["Noto Sans Regular"], "text-size": 13, "text-offset": [0, -1.2],
      },
      paint: { "text-color": "#10131b", "text-halo-color": "#fff", "text-halo-width": 2 },
    });
  }
  for (const id of ["closedEdge", "closed", "closedText"]) map.setFilter(id, filter);
}
