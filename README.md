# hokkaido-snowmap

北海道開発局の除雪実績と札幌市の生活道路の新雪除雪出動情報を確認する非公式の地図です。React、TypeScript、MapLibre GL JS と OpenFreeMap を使用しています。

- 地図下の作業区分で線とラベルの表示を切り替えます。
- 「周辺の通行止め」で表示範囲の規制線を確認できます。冬期通行止めは初期状態で非表示です。種別未確認の規制は残します。
- 初回は札幌圏を表示します。以降はこのブラウザに保存した中心位置と縮尺を復元します。全体表示で取得した区間を見渡せます。
- 札幌市の出動情報は地区単位です。道路ごとの作業完了や通行の安全は判断できません。

## ローカル起動

Node.js 24 以上で実行します。背景地図の表示には通信が必要です。

```sh
npm ci
npm run data -- --demo
npm run dev
```

デモは合成データです。実データをローカルで単発検証する場合は、デモ生成の代わりに `npm run data -- --fetch` を実行します。北海道開発局10地域と札幌市の公開ページを各1回取得し、国道と道道の規制情報と照合用の地域データも取得します。定期実行はありません。

`public/data/` は Git 管理外です。デモ生成は全データを上書きします。単発取得の失敗時は該当する提供元の前回の実データを残し、更新失敗を記録して終了コード1を返します。初回失敗時は該当データを表示できません。時刻は日本時間で表示し、取得から30分以上を目安に注意を表示します。

## テストと静的配信

```sh
npm test
npm run build
python3 -m http.server 18766 --bind 127.0.0.1 --directory dist/app
```

成果物は `dist/app/` です。生成時点のデータを含むので、実データ版を公開しないでください。

GitHub Pages の配信元を GitHub Actions にした場合、手動の Pages PoC は合成データでテストとビルドを行います。main で公開を明示的に選択した場合のみデプロイします。実データの定期取得・再配信は両提供元の条件を確認するまで無効です。

[データ仕様・検証記録](docs/sources.md)

## 公開版

[北海道の除雪と通行止め](https://shirokuma89dev.github.io/hokkaido-snowmap/) は非公式の地図です。北海道開発局の除雪実績と北海道地区道路情報の通行止めを GitHub Actions で約15分ごとに取得・加工します。取得時刻は各提供元の更新時刻とは異なります。運用手順は [データ提供元と検証記録](docs/sources.md) に記載しています。

路線データは © OpenStreetMap contributors、[ODbL 1.0](https://www.openstreetmap.org/copyright) に基づき提供します。[路線目録](https://shirokuma89dev.github.io/hokkaido-snowmap/data/routes/index.json) の各キーに .json を付けた同じディレクトリのファイルが各路線の座標列です。
