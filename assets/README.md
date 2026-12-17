# 北海道の路線形状

routes.json.gz は © OpenStreetMap contributors の [北海道抽出](https://download.geofabrik.de/asia/japan/hokkaido/)（Geofabrik、2026-12-16 版）から路線番号を抽出し、形状を簡略化したデータベースです。[Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/) で提供します。

更新時は scripts/routes.py で生成後、node scripts/route-archive.mjs --pack を実行します。展開には node scripts/route-archive.mjs を使います。
