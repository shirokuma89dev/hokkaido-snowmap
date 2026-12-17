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
    map.addLayer({
      id: "closed", type: "line", source: "closures",
      paint: {
        "line-color": ["match", ["get", "kind"], "winter", "#534e72", "regular", "#bd1333", "#8d4656"],
        "line-width": 6, "line-dasharray": [2, 1],
      },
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
  for (const id of ["closed", "closedText"]) map.setFilter(id, filter);
}
