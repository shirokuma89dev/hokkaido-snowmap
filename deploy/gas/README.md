# 開発局データの取得を Apps Script に分ける

10分ごとの起動は既存の Pages ワークフローだけが担当する。GAS は除雪10地域と規制2ファイル、更新日時のページを順番に取得し、圧縮して返す。道路情報の詳細照合は従来どおり Actions で実行する。閲覧時の GAS 呼び出しはない。

## 準備

1. AUTO_UPDATE を無効にしておく。個人の Apps Script プロジェクトに Code.gs を配置する。スクリプトプロパティ TOKEN に暗号学的乱数32バイトの16進文字列を設定する。MODE は未設定で停止する。
2. ウェブアプリとして自分の権限で実行し、匿名アクセスを許可する。第三者も起動でき、認証失敗でも実行枠を消費する。URLとトークンは公開しない。Drive、GitHub の書込権限は不要。
3. GitHub Actions の Secrets に GAS_URL（末尾 /exec）と GAS_TOKEN（TOKEN と同じ値）、Variables に FETCH_SOURCE=gas を設定する。直接取得の明示指定は direct。自動で切り替えない。

## 検証と運用

- ローカル検証は node --test poc/hkd/gas.test.mjs。合成データのみを使う。
- 提供元にクラウドからの取得方法を確認するまで MODE=live にしない。GAS の送信元は日本固定ではない。
- 確認後、MODE=live にし、main で live を指定して手動実行する。成功するとそのまま公開される。両ソースの時刻・内容を確認後に AUTO_UPDATE=true にする。
- 前回開始から10分まで90秒以内なら待機し、それより早い実行は失敗として公開を見送る。スケジュールの遅延や push との重複で更新が飛ぶことがある。
- HTTP 異常や配列以外の応答で MODE=stopped になる。AUTO_UPDATE も無効にし、原因確認後に手動で再開する。失敗時は既存公開分が残る。停止時の push は current-data の保存分に戻るため、保存時刻を確認する。
