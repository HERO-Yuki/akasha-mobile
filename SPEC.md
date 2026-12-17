# SPEC: タイトル検索（v0.3.7）

2026-12-17 設計（Claude）。本人の依頼: 検索機能を足す。対象はタイトルだけ。

## 1. 仕様
- **R-01** `src/search.ts` を新設（React に依存しない純粋な関数。`import` は型以外なし）。
  - `export function matchesTitle(title: string, query: string): boolean`
  - 表記の違いを吸収する: NFKC（全角英数・半角カナ）・大文字小文字・カタカナ→ひらがな。
  - 空白（全角含む）で区切った語は「すべて含む」。空・空白だけの query は true。
- **R-02** `App.tsx`: タブの行の下に検索欄（`TextInput`、placeholder「タイトルを検索」、×で消すボタン）。色は `src/theme.ts` の `C`。自動修正と自動大文字化は切る。
- **R-03** 対象はタイトル（`Track.name`）だけ。`folder` やパスは見ない。いま開いているタブの一覧を絞る。タブを切り替えても入力は残る。タブの件数表示は全件のまま。
- **R-04** 絞り込み中に行をタップして再生しても、再生キュー（次へ・連続再生・ランダム）は**絞り込む前のそのタブの一覧**にする。
- **R-05** 一致が無い時は「「<入力>」に当たるタイトルはありません。」を出す（一覧が取れていない時の文言が優先）。
- **R-06** 一覧はキーボードが出ていても 1 回のタップで再生できる（`keyboardShouldPersistTaps="handled"`）。スクロールでキーボードを閉じる（`keyboardDismissMode="on-drag"`）。
- **R-07** 一括削除の対象・スワイプ操作・再生バーの▶の挙動は変えない（▶は表示中の先頭でよい。キューは R-04 と同じ）。
- **R-08** `app.json` の version を 0.3.7 に。README の機能の説明に 1 行足す。

## 2. やらないこと
依存の追加、フォルダ名・本文の検索、検索履歴、ほかの画面やスタイルの変更、`package.json`・workflow の変更。

## 3. 合格チェック
- `node --experimental-strip-types --test tests/acceptance_search.test.mjs` が通る。
- `npx tsc --noEmit` が通る。

## 4. 検証後の追加（2026-12-17）
- **R-09** 行の横スワイプを始めたらキーボードを閉じる（`Keyboard.dismiss()`）。仕分け・削除の「元に戻す」が、キーボードの裏に隠れないようにするため。
- **R-10** タブの横 `ScrollView` にも `keyboardShouldPersistTaps="handled"` を付ける（1 回のタップで切り替わる）。
- **R-11** `visible` は `useMemo` にし、検索が空（空白だけ）の時は `tabTracks` をそのまま返す。
- **R-12** `playFromTab` は `playTrack` の近くに置き、「空の画面は操作を教える場所にする」のコメントは `emptyText` の直前に戻す。タップ処理の中で例外を投げず、見つからなければ何もしないでトーストで知らせる。
