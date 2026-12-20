# Hokkaido Snowmap

[北海道の除雪と通行止めを地図で見る](https://hokkaido-snowmap.shirokuma89.dev/)

北海道の国道などの除雪実績と、国道・道道の通行止めをまとめた非公式の地図です。

![札幌市周辺の除雪実績と通行止め](assets/screenshots/sapporo.webp)

| 国道12号の除雪状況 | 国道334号の通行止め |
| --- | --- |
| ![国道12号の全線を強調した地図](assets/screenshots/route-12.webp) | ![国道334号の規制区間と通行止めの理由](assets/screenshots/closure-334.webp) |

## 使い方

「札幌市」で周辺の状況を、「国道12号」で路線に沿った状況を確認できます。通行止めの区間を選ぶと、規制の理由や解除予定が表示されます。よく見る場所や路線は☆でお気に入りに登録できます。

除雪実績は国道と一部の高速道路が対象です。灰色の道でも除雪済みの場合があります。

## 免責事項

この地図は公開情報を独自に加工しており、更新の遅れや表示の誤り、通行止めの掲載漏れが生じることがあります。除雪実績は、現在の路面状態や安全な通行を保証するものではありません。

出発前に以下の公式サイトで最新情報を確認し、現地では標識や係員の指示に従ってください。

## 出典と利用条件

- **除雪実績**　[国土交通省 北海道開発局「除雪情報システム」](https://info-road.hdb.hkd.mlit.go.jp/snowplow/pc/top.html)の区間座標と作業区分を取得し、独自に色分けしています。二次利用にあたり、[北海道開発局「著作権について」](https://www.hkd.mlit.go.jp/ky/ki/kouhou/ud49g7000000omnw.html)の「権利表記がない場合は原則としてPDL 1.0に準拠」という趣旨の説明と、[公共データ利用規約（PDL 1.0）](https://www.digital.go.jp/resources/open_data/public_data_license_v1.0)冒頭の数値データは自由に利用できる旨の記載を参照しました。[除雪専用サイトの利用案内](https://info-road.hdb.hkd.mlit.go.jp/snowplow/pc/info.html)には、PDLの適用や定期取得の可否について明記がありません。
- **通行止め**　[国土交通省「道路情報提供システム」北海道の通行規制情報](https://www.road-info-prvs.mlit.go.jp/roadinfo/pc/pcTukokisei_81_1.html)の規制一覧と区間の位置情報を照合し、地図に表示しています。[「ご利用に際して」の著作権条項](https://www.road-info-prvs.mlit.go.jp/roadinfo/pc/pcWhenUsing_00_0.html)では、法令で認められた場合を除く無断転載等と、無断での改変を禁じています。
- **背景地図・路線**　[OpenFreeMap](https://openfreemap.org/) · © [OpenMapTiles](https://openmaptiles.org/) · © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)（ODbL 1.0）。[路線データ](assets/README.md)は道路番号をもとに抽出し、形状を簡略化しています。

## 技術構成

React・TypeScript・MapLibre GL JS で地図を描画し、GitHub Pages で公開しています。

- **除雪**　[Supabase](deploy/supabase/snow.sql) で10分ごとに取得し、[Cloudflare Workers](deploy/cloudflare/worker.js) でキャッシュします。
- **通行止め**　[GitHub Actions](.github/workflows/pages.yml) で取得し、サイトと一緒に更新します。
