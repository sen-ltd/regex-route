# regex-route

ブラウザだけで動く **Express スタイル route パターンのテスター**。`/users/:id` のようなパターンを書く → 候補 URL を貼る → 各 URL について **マッチ判定 + 抽出 params** がリアルタイムに表示される。

![regex-route の画面: パターン入力欄に `/users/:id(\d+)` が入力され、その下に生成された regex `^\/users\/(\d+)$` と keys `:id` が表示。テスト URL のテキストエリアには 7 個の URL が並び、結果テーブルでは /users/42 と /users/42?include=author が match (`id=42`)、/users/abc / /users / /users/%E5%B1%B1%E7%94%B0 / /posts/2026/05/16 / /files/a/b/c.txt は no match と表示](./assets/screenshot.png)

## ローカル起動

```sh
npm run serve        # python3 -m http.server 8094
# open http://localhost:8094
```

## サポートするパターン

[path-to-regexp@6](https://github.com/pillarjs/path-to-regexp) (Express 4 が同梱しているバージョン) の **実用サブセット**:

| 構文 | 説明 |
|---|---|
| `/static/segments` | 静的セグメント。regex メタ文字は自動エスケープ |
| `/users/:id` | 名前付きパラメータ。1 セグメント (`[^/]+`) にマッチ |
| `/users/:id?` | オプショナル。`/users` と `/users/123` の両方にマッチ |
| `/users/:id(\d+)` | inline regex で制約。`/users/abc` は no match |
| `/files/*` | ワイルドカード。残りのパス全部を `wild` パラメータに |

`:name+` / `:name*` (繰り返しセグメント) は意図的に未実装 — 実 Express コードではまず見ないので、教育目的のシンプル版に絞った。

## 純粋ロジックの分離

`route.js` は DOM 非依存:

- `compilePath(pattern)` — パターン → `{regex, keys, source, generated}`。`CompileError` を throw する
- `matchPath(compiled, url)` — URL → `{url, pathPart, query, params}` or `null`
- `testRoute(pattern, url)` — compile + match の shortcut
- `findMatchingParen(s, start)` — inline regex の `)` を見つける (`\)` エスケープ対応)
- `CompileError` — pos プロパティで失敗位置を持つカスタム Error

`script.js` は DOM の値を読んで `compilePath` + `matchPath` を呼び、テーブルを描く。

## テスト

```sh
npm test
```

23 ケース、テストフレームワーク不要 (`node --test`):

- **compilePath**: 静的セグメント / 単一 `:param` / 複数 `:param` / `?` 修飾子 / inline regex / `*` wildcard / regex メタ文字エスケープ
- **エラー処理**: `:` 単独、unmatched `(`、空 inline regex、非文字列入力 → `CompileError`
- **findMatchingParen**: ネスト、`\)` エスケープ、unmatched
- **matchPath**: query / hash strip、UTF-8 percent-decode、malformed percent-encoding の handling、非文字列 URL → null
- **testRoute**: shortcut の動作、compile error → null
- **組合せ**: `/api/:version(v\d+)/users/:id(\d+)?` のような実用的なネスト

## やらなかったこと

- **`:name+` / `:name*`** — 繰り返し修飾子。実 Express ルートではまず見ない、複雑度の割に教育的価値が低い
- **unnamed capture groups** — `()` 単独 (inline regex 構文と紛らわしい)
- **HTTP method (GET/POST) のテスト** — メソッドの match は別 layer (ルーター実装の仕事)

## ライセンス

MIT — see [LICENSE](./LICENSE).

<!-- sen-publish:links -->
## Links

- 🌐 Demo: https://sen.ltd/portfolio/regex-route/
- 📝 記事: https://qiita.com/sen-ltd/items/99c119dbc2980e077602
- 📝 dev.to: https://dev.to/sendotltd/reimplementing-path-to-regexp-in-100-lines-why-usersid-almost-never-works-the-way-you-expect-3aba
<!-- /sen-publish:links -->
