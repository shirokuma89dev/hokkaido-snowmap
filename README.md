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

出発前に[北海道開発局](https://info-road.hdb.hkd.mlit.go.jp/snowplow/pc/top.html)と[北海道地区道路情報](https://www.road-info-prvs.mlit.go.jp/roadinfo/pc/)で最新情報を確認し、現地では標識や係員の指示に従ってください。

## 技術構成

React・TypeScript・MapLibre GL JS で地図を描画し、GitHub Pages で公開しています。背景地図は OpenFreeMap、[路線データ](assets/README.md)は © OpenStreetMap contributors（ODbL 1.0）です。

- **除雪**　[Supabase](deploy/supabase/snow.sql) で10分ごとに取得し、[Cloudflare Workers](deploy/cloudflare/worker.js) でキャッシュします。
- **通行止め**　[GitHub Actions](.github/workflows/pages.yml) で取得し、サイトと一緒に更新します。
