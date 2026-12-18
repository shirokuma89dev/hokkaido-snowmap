import type { ReactNode } from "react";
import { closedSign, signs } from "./signs";

// 線の太さと端の形をそろえた自作のアイコン。
const line = (path: ReactNode, name = "icon") => () => <svg className={name} viewBox="0 0 20 20" fill="none" stroke="currentColor"
  strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{path}</svg>;

export const Next = line(<path d="m7.5 4.5 5.5 5.5-5.5 5.5" />, "icon next");
export const Back = line(<path d="M12.5 4.5 7 10l5.5 5.5" />);
export const Close = line(<path d="m5 5 10 10M15 5 5 15" />);
export const Search = line(<><circle cx="8.8" cy="8.8" r="5.3" /><path d="m13 13 4 4" /></>);
export const Pin = line(<><path d="M10 17.5c3.2-3.4 5.2-5.9 5.2-8.5a5.2 5.2 0 0 0-10.4 0c0 2.6 2 5.1 5.2 8.5Z" /><circle cx="10" cy="9" r="1.7" /></>, "icon pin");
export const External = line(<path d="M8 5H4.5v10.5H15V12M11.5 4.5h4v4M15 5l-6 6" />, "icon external");
export const Sun = line(<><circle cx="10" cy="10" r="3.4" /><path d="M10 2.6v1.6M10 15.8v1.6M2.6 10h1.6M15.8 10h1.6M4.8 4.8l1.1 1.1M14.1 14.1l1.1 1.1M15.2 4.8l-1.1 1.1M5.9 14.1l-1.1 1.1" /></>);
export const Star = ({ on }: { on: boolean }) => <svg className="icon" viewBox="0 0 20 20" fill={on ? "currentColor" : "none"} stroke="currentColor"
  strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="m10 2.9 2.2 4.5 4.9.7-3.6 3.5.9 4.9L10 14.2l-4.4 2.3.9-4.9-3.6-3.5 4.9-.7Z" /></svg>;
// お気に入りが満杯のときの印。星に斜線を引く。
export const StarOff = line(<><path d="m10 2.9 2.2 4.5 4.9.7-3.6 3.5.9 4.9L10 14.2l-4.4 2.3.9-4.9-3.6-3.5 4.9-.7Z" /><path d="m3 3 14 14" /></>);
export const Share = line(<path d="M10 12.5V3M6.5 6.5 10 3l3.5 3.5M6 9.5H5v8h10v-8h-1" />);
export const Moon = line(<path d="M16.5 11.8A7 7 0 0 1 8.2 3.5a7 7 0 1 0 8.3 8.3Z" />);

// 地図の通行止めの印と同じ形。
export const ClosedMark = () => <svg className="mark" viewBox="0 0 100 100" fill="none" stroke={closedSign.red} strokeWidth="12" aria-hidden="true">
  <circle cx="50" cy="50" r="49" fill="#fff" stroke="none" /><path d={closedSign.ring} /><path d={closedSign.cross} strokeWidth="10" />
</svg>;

export function RouteSign({ name }: { name: string }) {
  const [, kind, number] = name.match(/^(国道|道道)(\d+)号/) ?? [];
  if (!number) return <span className="sign" />;
  const { width, height, path, fill, rim, text } = signs[kind === "国道" ? "national" : "prefectural"];
  return <svg className="sign" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${kind}${number}号`}>
    <path d={path} fill={fill} stroke="#fff" strokeWidth={rim} />
    <text x={width / 2} y={text} fontSize={number.length > 3 ? 140 : number.length > 2 ? 170 : 195} textAnchor="middle" dominantBaseline="central">{number}</text>
  </svg>;
}
