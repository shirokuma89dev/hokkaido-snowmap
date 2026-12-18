# hokkaido-snowmap

[北海道の除雪と通行止め](https://hokkaido-snowmap.shirokuma89.dev/) は、北海道の道路情報を確認できる非公式の地図です。市町村や路線番号で検索できます。React、TypeScript、MapLibre GL JS と OpenFreeMap を使用しています。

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

## 公開版

GitHub Actions の Snowmap Pages は毎時7、17、27、37、47、57分に起動する設定です。起動や配信に遅れが生じる場合があります。失敗した回は公開せず、前回の配信内容を維持します。

- `AUTO_UPDATE=true` と `FETCH_SOURCE=roadinfo` で[北海道地区道路情報](https://www.road-info-prvs.mlit.go.jp/roadinfo/pc/)から通行止めを更新します。規制一覧と一次メッシュ、規制詳細を照合し、線形がある区間のみ表示します。取得時刻は公式の更新時刻とは異なります。
- 除雪実績はクラウドからの取得を停止しています。停止中は古い作業区間を非表示にし、[北海道開発局の公式地図](https://info-road.hdb.hkd.mlit.go.jp/snowplow/pc/top.html)を案内します。
- `current-data` リリースの `snapshot.json.gz` は参照用の保存データです。Actionsでは前回の公開データを参照し、メッシュを選択します。10分以内の push では再取得しません。

路線データは © OpenStreetMap contributors、[ODbL 1.0](https://www.openstreetmap.org/copyright) に基づき提供します。[路線目録](https://shirokuma89dev.github.io/hokkaido-snowmap/data/routes/index.json) の各キーに .json を付けた同じディレクトリのファイルが各路線の座標列です。
