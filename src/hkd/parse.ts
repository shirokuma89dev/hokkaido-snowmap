import type { Feature, LineString, MultiLineString } from "geojson";

export type Segment = Feature<LineString | MultiLineString, {
  colorClass: number;
  label: string;
  color: string;
}>;

export const statuses = [
  { label: "除雪作業中（直近15分）", color: "#df5800" },
  { label: "3時間以内", color: "#124bd0" },
  { label: "3〜6時間", color: "#337ec7" },
  { label: "6〜9時間", color: "#649fc2" },
];

// 公式地図で扱う2次元の線だけを読み取る。
function parseLine(line: string) {
  const points = line.split(",").map(point => {
    const pair = point.trim().split(/\s+/);
    const [lon, lat] = pair.map(Number);
    if (pair.length !== 2 || !pair.every(n => /^-?\d+(\.\d+)?$/.test(n))
        || Math.abs(lon) > 180 || Math.abs(lat) > 90) {
      throw new Error("不正な経緯度");
    }
    return [lon, lat];
  });
  if (points.length < 2) throw new Error("区間の座標が不足");
  return points;
}

export function parseGeometry(wkt: string): LineString | MultiLineString {
  const single = /^LINESTRING\s*\(([^()]+)\)$/.exec(wkt);
  if (single) return { type: "LineString", coordinates: parseLine(single[1]) };

  const multi = /^MULTILINESTRING\s*\(\s*\((.+)\)\s*\)$/.exec(wkt);
  if (!multi) throw new Error("未対応の区間形状");
  const lines = multi[1].split(/\)\s*,\s*\(/);
  return { type: "MultiLineString", coordinates: lines.map(parseLine) };
}

export function parseSegments(rows: unknown): Segment[] {
  if (!Array.isArray(rows)) throw new Error("区間一覧が配列ではありません");
  return rows.map(({ colorClass, gis_multiline }) => {
    if (typeof gis_multiline !== "string") throw new Error("区間形状がありません");
    if (!Number.isInteger(colorClass) || !statuses[colorClass]) {
      throw new Error("未知の作業区分: " + colorClass);
    }
    return {
      type: "Feature",
      properties: { colorClass, ...statuses[colorClass] },
      geometry: parseGeometry(gis_multiline),
    };
  });
}

// 公式地図のページ見出しにある「更新日時：2026/12/19 | 00:10」。JSON には更新日時がない。秒とタイムゾーンは書かれていないため日本時間の0秒とする。
export function parseUpdatedAt(html: string): string | null {
  const [, year, month, day, hour, minute] = html.match(/更新日時：\s*(\d{4})\/(\d{1,2})\/(\d{1,2})\s*\|\s*(\d{1,2}):(\d{2})/) ?? [];
  if (!year) return null;
  const time = Date.parse(`${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}T${hour.padStart(2, "0")}:${minute}:00+09:00`);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}
