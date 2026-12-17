import { closedSign, signs } from "./signs";

export const Next = () => <svg className="next" viewBox="0 0 16 16" fill="none" stroke="currentColor"
  strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
  <path d="m6 3.5 4.5 4.5L6 12.5" />
</svg>;

// 地図の通行止めの印と同じ形。
export const ClosedMark = () => <svg className="mark" viewBox="0 0 100 100" fill="none" stroke={closedSign.red} strokeWidth="12" aria-hidden="true">
  <circle cx="50" cy="50" r="49" fill="#fff" stroke="none" /><path d={closedSign.ring} /><path d={closedSign.cross} strokeWidth="10" />
</svg>;

export const External = () => <svg className="external" viewBox="0 0 16 16" fill="none" stroke="currentColor"
  strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label="（外部サイト）">
  <path d="M6.5 3.5h-3v9h9v-3M9.5 2.5h4v4M13 3 7.5 8.5" />
</svg>;

export function RouteSign({ name }: { name: string }) {
  const [, kind, number] = name.match(/^(国道|道道)(\d+)号/) ?? [];
  if (!number) return <span />;
  const { width, height, path, fill, rim, text } = signs[kind === "国道" ? "national" : "prefectural"];
  return <svg className="sign" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${kind}${number}号`}>
    <path d={path} fill={fill} stroke="#fff" strokeWidth={rim} />
    <text x={width / 2} y={text} fontSize={number.length > 3 ? 140 : number.length > 2 ? 170 : 195} textAnchor="middle" dominantBaseline="central">{number}</text>
  </svg>;
}
