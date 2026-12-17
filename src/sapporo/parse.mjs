// shortcut: 現行の固定テンプレート専用。可変の入れ子が増えたら HTML パーサーを使う。
export function parseDispatch(html) {
  const asOf = html.match(/<p class="align-right">(\d+年\d+月\d+日\d+時\d+分現在)<\/p>/)?.[1];
  const section = html.match(/<section class="area josetsu">([\s\S]*?)<\/section>/)?.[1];
  if (!asOf || !section) throw new Error("発表時点または地区一覧がありません");

  const legend = new Map();
  for (const [, code, label] of section.matchAll(/<dt><span class="(jst\d+)"><\/span><\/dt>\s*<dd>([^<]+)<\/dd>/g)) {
    legend.set(code, label);
  }

  const blocks = section.split('<div class="area_ttl">').slice(1);
  if (!blocks.length || blocks.length !== section.match(/<dt>作業状況/g)?.length) {
    throw new Error("地区と作業状況の件数が一致しません");
  }
  const districts = blocks.map(block => {
    const name = block.match(/<h4>([^<]+)<\/h4>/)?.[1];
    const status = block.match(/<dt>作業状況\s*([^<]+)<\/dt>\s*<dd><span class="(jst\d+)"><\/span><\/dd>/);
    const reason = block.match(/<dt>作業実施理由<\/dt>\s*<dd>([^<]*)<\/dd>/)?.[1];
    if (!name || !status || reason === undefined) throw new Error("地区情報が不完全です");
    const [, period, code] = status;
    if (!legend.has(code)) throw new Error("凡例にない作業状況: " + code);
    return { name, period, code, status: legend.get(code), reason };
  });
  return { asOf, districts };
}
