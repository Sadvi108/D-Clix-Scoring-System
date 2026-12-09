// Venue display. Reads the public feed GET /display/{key} (no sign-in) every 1.5 s; the server only
// sends what spectators may see. The key comes from the console's TV link and is kept on this device.
import { useFreeOrientation } from '@/hooks/useFreeOrientation';
import { useKeepAwake } from 'expo-keep-awake';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from '@/api/client';
import { toggleSides, usePkSides } from '@/features/judge/sideLayout';
import { api, texts, useTexts } from '@/live';
import { BoardBodyView } from '@/features/board/BoardBody';
import { buildBoardScreen } from '@/live/boardScreen';
import { asyncStorageKV } from '@/live/kvAsync';
import { usePolled } from '@/live/usePolled';
import { useTheme } from '@/theme/ThemeContext';
import { radius, space } from '@/theme/tokens';
import { Button, Icon, RuleBadge, Txt } from '@/ui/primitives';

const KEY = 'dclix.tvKey';

export default function Scoreboard() {
  useFreeOrientation();
  useKeepAwake();
  const params = useLocalSearchParams<{ key?: string }>();
  const [key, setKey] = useState<string | null>(params.key ?? null);
  const [ready, setReady] = useState(!!params.key);
  useEffect(() => {
    if (params.key) { void asyncStorageKV.set(KEY, params.key); return; }
    void asyncStorageKV.get(KEY).then((k) => { setKey(k); setReady(true); });
  }, [params.key]);
  const [note, setNote] = useState<string | undefined>(undefined);
  const save = (k: string) => { void asyncStorageKV.set(KEY, k); setNote(undefined); setKey(k); };
  const forget = (why?: string) => { void asyncStorageKV.remove(KEY); setNote(why); setKey(null); };
  if (!ready) return null;
  // A new Board mounts for every key, so re-entering the same key polls again from scratch.
  if (!key) return <KeyForm onKey={save} note={note} />;
  return <Board key={key} tvKey={key} onGone={() => forget('This TV key no longer works. Create a new TV link in the console.')} onForget={() => forget()} />;
}

function KeyForm({ onKey, note }: { onKey: (k: string) => void; note?: string }) {
  const router = useRouter();
  const { c } = useTheme();
  const [v, setV] = useState('');
  const key = v.trim().replace(/^.*\/display\//, '').replace(/\?.*$/, '');
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.ground, alignItems: 'center', justifyContent: 'center', padding: space[5] }}>
      <View style={[styles.form, { backgroundColor: c.surface, borderColor: c.hairline }]}>
        <Txt v="title">Venue display</Txt>
        {note ? <Txt v="body" color="alertText">{note}</Txt> : null}
        <Txt v="body" color="inkMuted">Paste the TV link or its key. The operator or chief creates it in the console (TV link).</Txt>
        <TextInput value={v} onChangeText={setV} placeholder="https://…/display/KEY or KEY" placeholderTextColor={c.inkMuted} autoCapitalize="none" autoCorrect={false}
          accessibilityLabel="TV link or key" style={[styles.input, { borderColor: c.controlBorder, color: c.ink }]} />
        <Button label="Show the board" icon="tv" block disabled={!key} onPress={() => onKey(key)} />
        <Button label="Back" variant="secondary" block onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </View>
    </SafeAreaView>
  );
}

function Board({ tvKey, onGone, onForget }: { tvKey: string; onGone: () => void; onForget: () => void }) {
  const router = useRouter();
  const { c } = useTheme();
  const { left } = usePkSides();
  useTexts(); // re-render when the language changes
  const { data, error, at } = usePolled(async () => {
    try {
      return await api.display(tvKey);
    } catch (e) {
      // An old or wrong key: name it by its code so the screen can ask for a new one.
      if (e instanceof ApiError && e.code === 'NOT_FOUND') throw new Error('NOT_FOUND');
      throw e;
    }
  }, 1500, [tvKey]);
  const [now, setNow] = useState(() => Date.now());
  // AUTO moves between screens as time passes (form result, game result, ranking), and clocks count:
  // re-render four times a second while there is a feed.
  const failing = !!error;
  useEffect(() => {
    if (!data && !failing) return;
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, [data, failing]);
  const gone = !!error && /not.?found|NOT_FOUND/i.test(error);
  useEffect(() => { if (gone) onGone(); }, [gone, onGone]);
  if (gone) return null;
  if (!data) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.ground, alignItems: 'center', justifyContent: 'center', gap: space[3] }}>
        <Txt v="heading" color="inkMuted">{error ?? 'Connecting…'}</Txt>
        <Button label="Change key" variant="secondary" onPress={onForget} />
      </SafeAreaView>
    );
  }
  const sc = buildBoardScreen(data, Math.max(0, now - at), undefined, texts.t);
  const h = sc.header;
  const lost = !!error && now - at > 5000;
  const pkLike = sc.body.kind === 'boards' || sc.body.kind === 'pkResult' || ((sc.body.kind === 'live' || sc.body.kind === 'other') && sc.body.sides.length > 1);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.ground }} edges={['top', 'left', 'right', 'bottom']}>
      <StatusBar style="light" />
      <View style={[styles.bar, { backgroundColor: c.surface, borderBottomColor: c.hairline }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel="Leave the venue display" hitSlop={10}
            style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? c.surfaceRaised : 'transparent' })}>
            <Icon name="menu" size={22} color={c.inkMuted} />
          </Pressable>
          <Txt v="label" color="inkMuted">Ring {h.ring}</Txt>
          {h.gameNo ? <Txt v="scoreLg" style={{ fontSize: 30 }}>{h.gameNo}</Txt> : null}
          {h.result ? <RuleBadge tone="draft" label="Result" /> : null}
        </View>
        <View style={{ flexShrink: 1, alignItems: 'center' }}>
          <Txt v="title" numberOfLines={1}>{h.category || h.tournament}</Txt>
          <Txt v="caption" color="inkMuted" numberOfLines={1}>{[h.round, h.category ? h.tournament : null].filter(Boolean).join(' · ')}</Txt>
        </View>
        <View style={{ flexDirection: 'row', gap: space[3], alignItems: 'center' }}>
          {pkLike ? <Button icon="swap" variant="secondary" label="Switch colours" accessibilityLabel="Switch blue and red sides" onPress={toggleSides} style={{ minHeight: 40, paddingHorizontal: 10 }} /> : null}
        </View>
      </View>

      <BoardBodyView body={sc.body} ring={h.ring} swap={left === 'hong'} />

      <View style={[styles.foot, { backgroundColor: c.surface, borderTopColor: c.hairline }]}>
        {/* A long "next" line truncates; the mode label keeps its room. */}
        <Txt v="overline" color="inkMuted" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>{sc.next ?? 'No further game'}</Txt>
        <Txt v="overline" color={lost ? 'alertText' : 'inkMuted'} numberOfLines={1} style={{ flexShrink: 0, textAlign: 'right' }}>{lost ? texts.t('wl_d_reconnect', 'Reconnecting…') : sc.modeLabel}</Txt>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  form: { width: '100%', maxWidth: 520, borderRadius: radius.lg, borderWidth: 1, padding: space[5], gap: space[3] },
  input: { minHeight: 48, borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space[3], fontSize: 16 },
  bar: { height: 72, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space[5], borderBottomWidth: 1, gap: space[3] },
  halves: { flex: 1 },
  half: { flex: 1, padding: space[6], gap: space[3], justifyContent: 'center' },
  tag: { height: 26, paddingHorizontal: 10, borderRadius: radius.sm, justifyContent: 'center' },
  idle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space[3], padding: space[5] },
  foot: { height: 72, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space[5], borderTopWidth: 1 },
});
