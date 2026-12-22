# ジム記録

自分用のジム記録Webアプリ。種目・重量・回数を記録し、GitHub上のMarkdownファイルに1行ずつ追記する。

- トークンと保存先は端末の中だけに保存する(このリポジトリには入れない)
- `node test_core.js` で読み書き部分のテスト
- `python tests/mock_server.py 8765` でGitHubのまねをするサーバーを立て、`/test.html` を開くと送信の流れを試せる
