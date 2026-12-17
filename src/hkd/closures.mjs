import { parseGeometry } from "./parse.ts";

const roadInfo = "https://www.road-info-prvs.mlit.go.jp/roadinfo/";

const text = html => html.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();

// 「爾志郡乙部町鳥山」から市町村名を取り出す。取り出せない表記はそのまま使う。
function municipality(address) {
  return address.replace(/^北海道/, "").replace(/^[^市町村\d]{1,4}郡|^余市郡/, "").match(/^(余市町|.+?[市町村区])/)?.[1] ?? address;
}

export function roadDetails(html) {
  const roads = new Map();
  for (const block of html.split('id="tukoKiseiDetail').slice(1)) {
    const id = block.match(/^([a-f0-9]+)"/)?.[1];
    const cells = number => [...block.matchAll(new RegExp(`class="smt_ud${number}\\s*"[^>]*>([\\s\\S]*?)</td>`, "g"))].map(m => m[1]);
    // 長い文字列は省略表示の後ろに全文の span が続く。
    const full = html => text(html?.match(/class="strFull[^>]*>([\s\S]*?)<\/span>/)?.[1] ?? html ?? "");
    const name = cells(2)[0]?.split("<span")[0];
    if (!id || !name) continue;
    const road = {
      // 公式一覧は長い路線名の途中で改行するため、番号の後ろ以外の空白を詰める。
      name: text(name).replace(/(?<=号 .*) /g, ""),
    };
    const [from, to] = [cells(3)[0], cells(4)[0]].map(cell => full(cell).replace(/^[始終]：/, "").normalize("NFKC"));
    if (from && to) {
      const places = [...new Set([from, to].map(municipality))];
      Object.assign(road, { from, to, place: places.join("〜") });
    }
    const reason = full(cells(8)[0]);
    if (reason) road.reason = reason;
    const date = cells(5)[1]?.trim().match(/^(\d{4})\/(\d\d)\/(\d\d)$/);
    const time = cells(6)[1]?.trim().match(/^\d\d:\d\d$/)?.[0];
    // 解除予定の欄はあるが日付がないときは null。欄自体が読めないときは項目を作らない。
    if (cells(5)[1] !== undefined) road.until = date ? `${date.slice(1).join("-")}T${time ?? "23:59"}` : null;
    roads.set(id, road);
  }
  return roads;
}

export function matchClosures(features, records, roads) {
  const byShape = new Map();
  for (const row of records) {
    if (row.kisei_jishi_jyokyo !== "1" || !["01", "08"].includes(row.kisei_naiyo_cd)) continue;
    const shape = JSON.stringify(JSON.parse(row.geo_json).geometry);
    const winter = row.kisei_naiyo_cd === "01" && row.kisei_naiyo_shosai_cd === "002";
    const road = roads.get(row.same_tukokisei_info_id);
    byShape.set(shape, { id: row.same_tukokisei_info_id, winter, road, truck: row.kisei_naiyo_cd === "08" });
  }
  for (const feature of features) {
    const match = byShape.get(JSON.stringify(feature.geometry));
    const p = feature.properties;
    if (!match || match.truck !== p.truck) continue;
    p.id = match.id;
    p.kind = match.winter ? "winter" : "regular";
    Object.assign(p, match.road);
  }
}

export function unlocated(html, features) {
  const mapped = new Set(features.map(f => f.properties.id));
  const roads = roadDetails(html);
  const result = new Map();
  for (const block of html.split('id="tukoKiseiDetail').slice(1)) {
    const id = block.split('"')[0];
    const icon = block.match(/icon_stop(?:_winter|_kouji)?\.png/)?.[0];
    if (!icon || mapped.has(id) || !roads.has(id)) continue;
    result.set(id, { id, ...roads.get(id), winter: icon === "icon_stop_winter.png" });
  }
  return [...result.values()];
}

async function enrich(features, download) {
  const page = await download(roadInfo + "pc/pcTukokisei_81_1.html");
  const script = page.match(/src="\.\.\/(backup\/\d+\/\w+\/\w+\.js)"/)?.[1];
  if (!script) throw new Error("規制情報の配信先が不明です");
  const config = await download(roadInfo + script);
  const path = config.match(/CREATE_JSON_PATH\s*=\s*"\.\/\.\.\/(backup\/\d+\/\w+\/)"/)?.[1];
  if (!path) throw new Error("規制情報の配信先が不明です");
  const html = await download(roadInfo + "pc/pcTukokiseiList_81_1.html");
  const roads = roadDetails(html);
  // 公式の一次メッシュ。冬期と確定した区間は通常規制の照会から除く。
  for (const group of ["TokiTuko", "TukoKisei"]) {
    const meshes = new Set(features.filter(f => f.properties.kind === "unknown").map(f => {
      const [lon, lat] = f.properties.point;
      return Math.floor(lat * 1.5) * 100 + Math.floor(lon) - 100;
    }));
    for (const mesh of meshes) {
      const rows = JSON.parse(await download(roadInfo + path + group + "/" + mesh + ".json"));
      matchClosures(features, rows, roads);
    }
  }
  return unlocated(html, features);
}

export async function prepareClosures(download) {
  const features = [];
  let missing = 0;
  for (const file of ["nationalHighway", "localRoad"]) {
    const rows = JSON.parse(await download("https://info-road.hdb.hkd.mlit.go.jp/snowplow/json/" + file + ".json"));
    if (!Array.isArray(rows)) throw new Error("規制情報の形式が不正です");
    for (const row of rows) {
      const match = row.ipoint?.match(/^POINT\(([\d.]+) ([\d.]+)\)$/);
      const point = match?.slice(1).map(Number);
      if (!row.gis_multiline || !point || !(point[0] >= 139 && point[0] <= 149 && point[1] >= 41 && point[1] <= 46)
          || ![1, 8].includes(row.rst_code)) {
        missing++;
        continue;
      }
      const geometry = parseGeometry(row.gis_multiline);
      const name = file === "nationalHighway" ? "国道" : "道道";
      features.push({ type: "Feature", geometry, properties: { point, name, truck: row.rst_code === 8, kind: "unknown" } });
    }
  }
  let unmapped;
  try {
    unmapped = await enrich(features, download);
  } catch (error) {
    console.warn("規制種別の照合を中断しました", error.message);
  }
  for (const { properties: p } of features) {
    p.label = p.name + " " + (p.truck ? "大型車通行止め" : p.kind === "winter" ? "冬期通行止め" : "通行止め");
    if (p.kind === "unknown") p.label += "（種別未確認）";
  }
  return { features, missing, unmapped };
}
