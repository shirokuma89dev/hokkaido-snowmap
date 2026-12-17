import { useState } from "react";
import type { View } from "../closures";
import { Freshness, useSnapshot, type Meta } from "../snapshot";

type City = Meta & {
  asOf: string;
  districts: { name: string; period: string; status: string; reason: string }[];
};

const key = "snowmap.district";
function savedDistrict() {
  try { return localStorage.getItem(key) ?? ""; } catch { return ""; }
}

// 札幌市域を囲むおおまかな矩形。欄を出すかどうかだけに使い、地区の判定には使わない。
const nearSapporo = (view: View) =>
  view.west < 141.51 && view.east > 140.99 && view.south < 43.19 && view.north > 42.78;

export function CityStatus({ view }: { view: View | null }) {
  const city = useSnapshot<City>("sapporo", "districts");
  const [name, setName] = useState(savedDistrict);
  const districts = city?.districts ?? [];
  const mine = districts.find(d => d.name === name);
  const wards = [...new Set(districts.map(d => d.name.split(" ")[0]))];
  const statuses = [...new Set(districts.map(d => d.status))];

  // 地区を選んだ人には、地図がどこを向いていても出す。
  if (!mine && !(view && nearSapporo(view))) return null;

  return <section className="plate city" aria-labelledby="city-title">
    <header>
      <h2 id="city-title">札幌市の生活道路</h2>
      {city?.asOf && !city.failed && !city.demo ? <small>{city.asOf.replace(/^\d+年/, "")}</small> : <Freshness sources={[["札幌市", city]]} />}
    </header>
    {districts.length > 0 && <>
      <select aria-label="地区" value={mine ? name : ""} onChange={event => {
        setName(event.target.value);
        try { localStorage.setItem(key, event.target.value); } catch { /* 保存は任意 */ }
      }}>
        <option value="">自分の地区を選ぶ</option>
        {wards.map(ward => <optgroup key={ward} label={ward}>
          {districts.filter(d => d.name.split(" ")[0] === ward).map(d =>
            <option key={d.name} value={d.name}>{d.name}</option>)}
        </optgroup>)}
      </select>
      {mine ? <p key={name}>{mine.status}
        <small>地区全体の状況</small>
        {mine.reason && mine.reason !== "－" && <small>理由：{mine.reason}</small>}
      </p> : statuses.map(status => <p key={status}>{status}
        <small>{statuses.length === 1 ? "すべての地区" : `${districts.filter(d => d.status === status).length}地区`}</small>
      </p>)}
    </>}
  </section>;
}
