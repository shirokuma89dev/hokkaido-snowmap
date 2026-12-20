import list from "./places.json" with { type: "json" };

export type Place = { name: string; kana: string; at: [number, number] };
// 札幌市の区は「札幌市手稲区」の形で、市町村と並べて持つ。
export const places: Place[] = (list as [string, string, number, number][])
  .map(([name, kana, lon, lat]) => ({ name, kana, at: [lon, lat] }));

const normal = (text: string) => text.normalize("NFKC").replace(/\s/g, "").toLowerCase()
  .replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 0x60));

// 前から一致するものを先に出す。「手稲」のような区の名前だけでも見つける。
export function findPlaces(input: string): Place[] {
  const text = normal(input);
  if (!text) return [];
  const score = ({ name, kana }: Place) => name === text ? 0 : name.startsWith(text) || kana.startsWith(text) ? 1
    : name.includes(text) || kana.includes(text) ? 2 : 3;
  return places.map(place => ({ place, score: score(place) })).filter(item => item.score < 3)
    .sort((a, b) => a.score - b.score || a.place.name.length - b.place.name.length).map(item => item.place);
}

export function distance([ax, ay]: number[], [bx, by]: number[]) {
  return Math.hypot((ax - bx) * Math.cos(ay * Math.PI / 180), ay - by) * 111.2;
}

const isWard = (name: string) => /^札幌市.+区$/.test(name);

// 検索後の表示名がお気に入りの登録名になるため、区を選んだときは区が見える倍率まで拡大する。
export function placeZoom(name: string) {
  return isWard(name) ? 12 : 10;
}

// 行政界は持っていないため、中心地がいちばん近い市町村を返す。画面では「周辺」と添える。
export function nearestPlace(at: number[], zoom: number): Place {
  const wards = zoom >= 11.5;
  return places.filter(({ name }) => wards ? name !== "札幌市" : !isWard(name))
    .reduce((a, b) => distance(at, a.at) <= distance(at, b.at) ? a : b);
}
