import { Map, NavigationControl, GeolocateControl, LngLatBounds, Popup } from "maplibre-gl";
import type { Segment } from "./hkd/parse";

export function createMap(container: HTMLElement, features: Segment[], onError: () => void) {
  const bounds = new LngLatBounds();
  for (const { geometry } of features) {
    const lines = geometry.type === "LineString" ? [geometry.coordinates] : geometry.coordinates;
    for (const line of lines) {
      for (const [lon, lat] of line) bounds.extend([lon, lat]);
    }
  }

  const map = new Map({
    container,
    center: [141.3544, 43.0618],
    zoom: 12,
    bounds: bounds.isEmpty() ? undefined : bounds,
    fitBoundsOptions: { padding: 52, maxZoom: 14 },
  });
  map.on("error", onError);
  map.addControl(new NavigationControl());
  map.addControl(new GeolocateControl({}));
  map.setStyle("https://tiles.openfreemap.org/styles/liberty", {
    localIdeographFontFamily: '"Hiragino Sans", "Noto Sans JP", sans-serif',
    transformStyle: (_, style) => {
      for (const layer of style.layers) {
        if (layer.type !== "symbol" || !layer.layout) continue;
        const field = layer.layout["text-field"];
        if (field && JSON.stringify(field).includes('"name:latin"')) {
          layer.layout["text-field"] = ["coalesce", ["get", "name:ja"], ["get", "name"], ["get", "name:latin"]];
        }
      }
      return style;
    },
  });

  map.once("load", () => {
    map.addSource("snow", { type: "geojson", data: { type: "FeatureCollection", features } });
    const label = map.getStyle().layers.find(layer => layer.type === "symbol");
    map.addLayer({
      id: "segments", type: "line", source: "snow",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": ["get", "color"],
        "line-width": ["interpolate", ["linear"], ["zoom"], 8, 4, 15, 9],
      },
    }, label?.id);
    map.on("click", event => {
      const { x, y } = event.point;
      const [hit] = map.queryRenderedFeatures([[x - 8, y - 8], [x + 8, y + 8]], { layers: ["segments"] });
      if (hit) new Popup().setLngLat(event.lngLat).setText(hit.properties.label).addTo(map);
    });
  });
  return map;
}
