import { useRef } from "react";
import { Freshness, useSnapshot, type Meta } from "../snapshot";

type City = Meta & {
  asOf: string;
  districts: { name: string; period: string; status: string; reason: string }[];
};

export function CityList() {
  const city = useSnapshot<City>("sapporo", "districts");
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <button onClick={() => dialog.current?.showModal()}>
      <svg width="24" height="20" viewBox="0 0 24 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 18V8l6-5 6 5v10H2Zm4 0v-6h4v6m4 0h8V6h-5l-4-4-2 2m6 6h2m-2 4h2" />
      </svg>
      札幌市の出動情報
    </button>
    <dialog ref={dialog} aria-labelledby="city-title">
      <header>
        <strong id="city-title">札幌市の生活道路</strong>
        <button onClick={() => dialog.current?.close()}>閉じる</button>
      </header>
      <section>
        <a href="https://www4.city.sapporo.jp/cgi-bin/kensetsu/yuki/jyosetsu.cgi">札幌市</a>　{city?.asOf}
        <div><Freshness data={city} /></div>
        <p>地区単位の新雪除雪の出動情報です。個々の道路の作業状況とは異なる場合があります。</p>
        {city?.districts.map(d => <article key={d.name}>
          <strong>{d.name}</strong>
          <div>{d.status} {d.period}</div>
          {d.reason && d.reason !== "－" && <div>{d.reason}</div>}
        </article>)}
      </section>
    </dialog>
  </>;
}
