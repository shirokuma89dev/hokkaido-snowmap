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

除雪後も積雪や凍結がある場合があります。出発前に公式サイトで最新の通行規制をご確認ください。

## 出典

- **除雪実績**　[北海道開発局「除雪情報システム」](https://info-road.hdb.hkd.mlit.go.jp/snowplow/pc/top.html)の区間を作業状況別に色分けしています。
- **通行止め**　[国土交通省「道路情報提供システム」](https://www.road-info-prvs.mlit.go.jp/roadinfo/pc/pcTukokisei_81_1.html)の規制一覧と位置情報を照合して表示しています。
- **背景地図・路線**　[OpenFreeMap](https://openfreemap.org/) · © [OpenMapTiles](https://openmaptiles.org/) · © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)（ODbL 1.0）。[路線データ](assets/README.md)は道路番号をもとに抽出し、形状を簡略化しています。

参考資料　[北海道開発局「著作権について」](https://www.hkd.mlit.go.jp/ky/ki/kouhou/ud49g7000000omnw.html)・[公共データ利用規約（PDL 1.0）](https://www.digital.go.jp/resources/open_data/public_data_license_v1.0)

## お問い合わせ

掲載内容の修正・削除やデータ利用に関するご連絡は、開発者の [shirokuma89dev](https://github.com/shirokuma89dev)（[code@shirokuma89.dev](mailto:code@shirokuma89.dev)）までお願いします。

## 技術構成

React・TypeScript・MapLibre GL JS で地図を描画し、GitHub Pages で公開しています。

- **除雪**　[Supabase](deploy/supabase/snow.sql) で10分ごとに取得し、[Cloudflare Workers](deploy/cloudflare/worker.js) でキャッシュします。
- **通行止め**　[GitHub Actions](.github/workflows/pages.yml) で取得し、サイトと一緒に更新します。
