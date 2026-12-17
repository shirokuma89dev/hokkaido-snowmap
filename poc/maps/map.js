const container = document.getElementById("map");

async function loadStyle(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`スタイル取得失敗（${response.status}）`);
  return response.json();
}

async function getStyle(source) {
  if (source === "gsi") {
    const protocol = new pmtiles.Protocol();
    maplibregl.addProtocol("pmtiles", protocol.tile);
    const style = await loadStyle("https://gsi-cyberjapan.github.io/optimal_bvmap/style/std.json");
    style.sources.v.attribution = '<a href="https://github.com/gsi-cyberjapan/optimal_bvmap">国土地理院 最適化ベクトルタイル</a>';
    return style;
  }

  const style = await loadStyle("https://tiles.openfreemap.org/styles/liberty");
  for (const layer of style.layers) {
    const field = layer.layout?.["text-field"];
    // 国道番号などの ref はそのまま残す。
    if (field && JSON.stringify(field).includes('"name:latin"')) {
      layer.layout["text-field"] = ["coalesce", ["get", "name:ja"], ["get", "name"], ["get", "name:latin"]];
    }
  }
  return style;
}

async function start() {
  const style = await getStyle(container.dataset.source);
  const map = new maplibregl.Map({
    container, style, center: [141.3544, 43.0618], zoom: 13,
    minZoom: 4, maxZoom: 17.99, hash: true,
    localIdeographFontFamily: '"Hiragino Sans", "Noto Sans JP", sans-serif',
  });
  map.addControl(new maplibregl.NavigationControl());
}

start().catch(error => {
  container.textContent = "地図を読み込めませんでした。 " + error.message;
});
