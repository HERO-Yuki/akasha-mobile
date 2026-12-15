// 検証用（本番の Akasha とは別アプリ）。
// 「ファイル」アプリでフォルダを選ぶ → 覚える → 次回起動後も一覧 → 再生 → 移動、が Dropbox / OneDrive で動くかだけを見る。
// 削除はしない。移動は専用の _akasha_spike フォルダへ入れて、すぐ元に戻す。
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet, SafeAreaView } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory } from 'expo-file-system';
import { useAudioPlayer, useAudioPlayerStatus, setAudioModeAsync } from 'expo-audio';
import { makeBookmark, resolveBookmark, listDirectory, materialize, makeDirectory, moveItem } from './modules/akasha-bookmark';

type SlotId = 'dropbox' | 'onedrive';
type Saved = { name: string; uri: string; bookmark?: string };
type Entry = { uri: string; name: string; isDir: boolean; size?: number };

const KEY = 'akasha-spike-v1';
const AUDIO = /\.(m4a|mp3|wav|aac|flac|mp4)$/i;
const SLOTS: { id: SlotId; label: string }[] = [
  { id: 'dropbox', label: 'Dropbox' },
  { id: 'onedrive', label: 'OneDrive' },
];

const ts = () => new Date().toTimeString().slice(0, 8);
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export default function Spike() {
  const [saved, setSaved] = useState<Partial<Record<SlotId, Saved>>>({});
  const [roots, setRoots] = useState<Partial<Record<SlotId, string>>>({}); // 実際にアクセスできる uri
  const [entries, setEntries] = useState<Partial<Record<SlotId, Entry[]>>>({});
  const [logs, setLogs] = useState<string[]>([]);
  const [src, setSrc] = useState<string | null>(null);
  const player = useAudioPlayer(src ? { uri: src } : null);
  const status = useAudioPlayerStatus(player);
  const playT0 = useRef(0);

  const log = useCallback((s: string) => setLogs((l) => [`${ts()} ${s}`, ...l].slice(0, 200)), []);

  const persist = async (next: Partial<Record<SlotId, Saved>>) => {
    setSaved(next);
    await AsyncStorage.setItem(KEY, JSON.stringify(next));
  };

  const list = useCallback(
    async (slot: SlotId, uri: string, label: string) => {
      const r = await listDirectory(uri);
      if (r.error || !r.entries) {
        log(`[${slot}] ${label}: 一覧NG ${r.error}`);
        return false;
      }
      const out: Entry[] = r.entries.map((e) => ({ uri: e.uri, name: e.name, isDir: e.isDir, size: e.size >= 0 ? e.size : undefined }));
      out.sort((x, y) => Number(y.isDir) - Number(x.isDir) || x.name.localeCompare(y.name));
      setEntries((e) => ({ ...e, [slot]: out }));
      log(`[${slot}] ${label}: 一覧OK ${out.length}件`);
      return true;
    },
    [log],
  );

  // 起動時：保存済みのフォルダを2通りで開き直す（そのままの uri / ブックマーク経由）
  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' }).catch(() => {});
    (async () => {
      const raw = await AsyncStorage.getItem(KEY);
      const s: Partial<Record<SlotId, Saved>> = raw ? JSON.parse(raw) : {};
      setSaved(s);
      log(`起動：保存済み ${Object.keys(s).length} 件`);
      for (const slot of SLOTS) {
        const sv = s[slot.id];
        if (!sv) continue;
        log(`[${slot.id}] 保存名 ${sv.name}`);
        list(slot.id, sv.uri, '起動直後・保存したuriそのまま');
        if (sv.bookmark) await reopen(slot.id, sv, s);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reopen = async (slot: SlotId, sv: Saved, cur: Partial<Record<SlotId, Saved>>) => {
    const r = await resolveBookmark(sv.bookmark!);
    if (r.error || !r.uri) {
      log(`[${slot}] ブックマーク復元NG ${r.error}`);
      return;
    }
    log(`[${slot}] ブックマーク復元OK stale=${r.stale} access=${r.accessStarted}`);
    setRoots((x) => ({ ...x, [slot]: r.uri }));
    if (r.newBookmark) await persist({ ...cur, [slot]: { ...sv, uri: r.uri, bookmark: r.newBookmark } });
    list(slot, r.uri, '復元したuriで');
  };

  const pick = async (slot: SlotId) => {
    try {
      const dir = await Directory.pickDirectoryAsync();
      log(`[${slot}] 選択: ${dir.name} (${dir.uri})`);
      const b = await makeBookmark(dir.uri);
      if (b.error) log(`[${slot}] ブックマーク作成NG ${b.error}`);
      else log(`[${slot}] ブックマーク作成OK (${b.bookmark?.length}文字)`);
      const sv: Saved = { name: dir.name, uri: dir.uri, bookmark: b.bookmark };
      await persist({ ...saved, [slot]: sv });
      setRoots((x) => ({ ...x, [slot]: dir.uri }));
      list(slot, dir.uri, '選択直後');
    } catch (e) {
      log(`[${slot}] 選択NG/キャンセル ${msg(e)}`);
    }
  };

  const play = async (uri: string, name: string) => {
    log(`再生開始要求: ${name}`);
    playT0.current = Date.now();
    const m = await materialize(uri); // クラウドだけのファイルは、ここで端末に降ろしてから鳴らす
    if (m.error) log(`実体化NG ${m.error}（そのまま再生を試す）`);
    else log(`実体化OK ${m.size}B ${Date.now() - playT0.current}ms`);
    setSrc(uri);
  };
  useEffect(() => {
    if (!src) return;
    try { player.play(); } catch (e) { log(`play NG ${msg(e)}`); }
  }, [src]); // eslint-disable-line react-hooks/exhaustive-deps
  const startedLogged = useRef('');
  useEffect(() => {
    if (status.playing && startedLogged.current !== src) {
      startedLogged.current = src ?? '';
      log(`再生が始まった（要求から ${Date.now() - playT0.current}ms）`);
    }
  }, [status.playing]); // eslint-disable-line react-hooks/exhaustive-deps

  const readTest = async (slot: SlotId, e: Entry) => {
    const t0 = Date.now();
    const m = await materialize(e.uri);
    if (m.error) log(`[${slot}] 読み取りNG ${e.name} ${m.error}`);
    else log(`[${slot}] 読み取りOK ${e.name} ${m.size}B ${Date.now() - t0}ms`);
  };

  // 往復の移動テスト：選んだフォルダ直下に _akasha_spike を作り、そこへ移動→すぐ元の場所に戻す。削除はしない。
  const moveTest = async (slot: SlotId, e: Entry) => {
    const root = roots[slot];
    if (!root) return log(`[${slot}] 先にフォルダを開き直してください`);
    const origDir = e.uri.replace(/[^/]+\/?$/, '');
    const mk = await makeDirectory(root, '_akasha_spike');
    if (mk.error || !mk.uri) return log(`[${slot}] _akasha_spike 作成NG ${mk.error}`);
    log(`[${slot}] _akasha_spike OK`);
    const t0 = Date.now();
    const a = await moveItem(e.uri, mk.uri);
    if (a.error || !a.uri) return log(`[${slot}] 移動NG ${a.error}`);
    log(`[${slot}] 移動OK→_akasha_spike ${e.name} ${Date.now() - t0}ms`);
    const b = await moveItem(a.uri, origDir);
    if (b.error) return log(`[${slot}] 戻しNG ${b.error}（_akasha_spike の中にあります）`);
    log(`[${slot}] 元の場所へ戻したOK`);
    list(slot, root, '移動テスト後');
  };

  const open = (slot: SlotId, uri: string, name: string) => {
    setRoots((x) => ({ ...x, [slot]: uri }));
    list(slot, uri, `開く ${name}`);
  };

  return (
    <SafeAreaView style={s.root}>
      <Text style={s.h1}>Akasha 検証（本番とは別アプリ）</Text>
      <ScrollView style={{ flex: 1 }}>
        {SLOTS.map((sl) => {
          const sv = saved[sl.id];
          const list_ = entries[sl.id];
          return (
            <View key={sl.id} style={s.card}>
              <Text style={s.h2}>{sl.label}</Text>
              <Text style={s.dim}>保存: {sv ? sv.name : '（なし）'}</Text>
              <View style={s.row}>
                <Btn t="フォルダを選ぶ" on={() => pick(sl.id)} />
                {sv?.bookmark && <Btn t="開き直す" on={() => reopen(sl.id, sv, saved)} />}
                {roots[sl.id] && <Btn t="一覧更新" on={() => list(sl.id, roots[sl.id]!, '手動更新')} />}
              </View>
              {list_?.map((e) => (
                <View key={e.uri} style={s.item}>
                  <Text style={s.name} numberOfLines={2}>
                    {e.isDir ? '📁 ' : '🎵 '}{e.name}{e.size != null ? `  (${(e.size / 1e6).toFixed(1)}MB)` : ''}
                  </Text>
                  <View style={s.row}>
                    {e.isDir ? (
                      <Btn t="開く" on={() => open(sl.id, e.uri, e.name)} />
                    ) : (
                      <>
                        {AUDIO.test(e.name) && <Btn t="再生" on={() => play(e.uri, e.name)} />}
                        <Btn t="読むだけ" on={() => readTest(sl.id, e)} />
                        <Btn t="移動→戻す" on={() => moveTest(sl.id, e)} />
                      </>
                    )}
                  </View>
                </View>
              ))}
            </View>
          );
        })}
        <View style={s.card}>
          <Text style={s.h2}>再生</Text>
          <Text style={s.dim}>
            {src ? `${status.playing ? '再生中' : '停止/読込中'} ${status.currentTime.toFixed(1)}s / ${status.duration.toFixed(1)}s` : '未選択'}
          </Text>
          <View style={s.row}>
            <Btn t="一時停止" on={() => player.pause()} />
            <Btn t="再開" on={() => player.play()} />
          </View>
        </View>
        <View style={s.card}>
          <Text style={s.h2}>ログ（長押しでコピー）</Text>
          <Text selectable style={s.log}>{logs.join('\n')}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Btn({ t, on }: { t: string; on: () => void }) {
  return (
    <Pressable onPress={on} style={s.btn}>
      <Text style={s.btnT}>{t}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#17181C', padding: 12 },
  h1: { color: '#fff', fontSize: 16, fontWeight: '700', marginBottom: 8 },
  h2: { color: '#fff', fontSize: 15, fontWeight: '600' },
  dim: { color: '#9aa', fontSize: 12, marginVertical: 4 },
  card: { backgroundColor: '#22242a', borderRadius: 8, padding: 10, marginBottom: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  item: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#444', paddingVertical: 6 },
  name: { color: '#ddd', fontSize: 12 },
  btn: { backgroundColor: '#3b6ea5', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 6 },
  btnT: { color: '#fff', fontSize: 12 },
  log: { color: '#bcd', fontSize: 11, fontFamily: 'Menlo' },
});
