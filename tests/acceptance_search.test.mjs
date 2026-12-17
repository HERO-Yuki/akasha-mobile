// 受け入れテスト（SPEC.md タイトル検索）。保護ファイル: Codex・検証役は変更しない。
import test from 'node:test';
import assert from 'node:assert/strict';
import { matchesTitle } from '../src/search.ts';

test('R-01 部分一致と、表記の違いの吸収', () => {
  assert.ok(matchesTitle('Game Music Podcast 第3回.mp3', 'music'));
  assert.ok(matchesTitle('ＡＢＣ ラジオ', 'abc'));
  assert.ok(matchesTitle('abc radio', 'ＡＢＣ'));
  assert.ok(matchesTitle('ゲーム開発の話', 'げーむ'));
  assert.ok(matchesTitle('ﾎﾟｯﾄﾞｷｬｽﾄ', 'ポッドキャスト'));
});

test('R-01 空白区切りはすべて含む。空は全部通す', () => {
  assert.ok(matchesTitle('時事ニュース まとめ 12月', 'まとめ　時事'));
  assert.ok(!matchesTitle('時事ニュース まとめ', '時事 経済'));
  assert.ok(matchesTitle('何でも', ''));
  assert.ok(matchesTitle('何でも', ' 　 '));
});

test('R-01 一致しないものは通さない', () => {
  assert.ok(!matchesTitle('ゲーム開発の話', '料理'));
});
