// Chief · Rounds from GET /rounds: head-to-head categories with their games (tap → game detail) and the
// cut-off rounds (tap → ranking and "Confirm qualifiers").
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { ChiefShell } from '@/features/chief/ChiefShell';
import { ToneTag } from '@/features/chief/ToneTag';
import { api, texts, useTexts } from '@/live';
import { roundsView } from '@/live/chiefView';
import { usePolled } from '@/live/usePolled';
import { useTheme } from '@/theme/ThemeContext';
import { radius, space } from '@/theme/tokens';
import { Notice } from '@/ui/console';
import { Icon, Txt } from '@/ui/primitives';

export default function Rounds() {
  return <ChiefShell tab="rounds"><List /></ChiefShell>;
}

function List() {
  useTexts();
  const t = texts.t;
  const router = useRouter();
  const { c } = useTheme();
  const { data, error } = usePolled(() => api.rounds(), 5000, []);
  const v = data ? roundsView(data, t) : null;
  const row = (key: string, title: string, sub: string, onPress: () => void, right?: React.ReactNode, pct?: number) => (
    <Pressable key={key} accessibilityRole="button" accessibilityLabel={`${title}. ${sub}`} onPress={onPress}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.surfaceRaised : c.surface, borderColor: c.hairline }]}>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Txt v="label" style={{ fontSize: 16 }}>{title}</Txt>
        <Txt v="caption" color="inkMuted">{sub}</Txt>
        {pct != null ? <View style={[styles.track, { backgroundColor: c.surfaceSunken }]}><View style={{ width: `${pct}%`, height: '100%', backgroundColor: c.ok }} /></View> : null}
      </View>
      {right}
      <Icon name="chevron" size={18} color={c.inkMuted} />
    </Pressable>
  );
  return (
    <>
      <View style={{ gap: 2 }}>
        <Txt v="title" style={{ fontSize: 26 }}>{t('tab_rounds', 'Rounds')}</Txt>
        <Txt v="caption" color="inkMuted">{data ? data.date : ''}</Txt>
      </View>
      <Notice text={error && !data ? error : null} />
      {!v ? <Txt v="body" color="inkMuted">{t('wl_loading', 'Loading…')}</Txt> : v.empty ? <Txt v="body" color="inkMuted">{t('wl_res_none', 'No cut-off round has games on {date}.', { date: data?.date ?? '' })}</Txt> : null}
      {v?.pk.map((grp) => (
        <View key={grp.title} style={{ gap: space[2] }}>
          <Txt v="overline" color="inkMuted" style={{ marginTop: space[2] }}>{grp.title}</Txt>
          {grp.games.map((g) => row(g.gameId + (g.ring ?? ''), g.title, g.sub, () => router.push({ pathname: '/chief/game/[id]', params: g.ring ? { id: g.gameId, ring: g.ring } : { id: g.gameId } })))}
        </View>
      ))}
      {/* Cut-off rounds by state (portal Dec 2026): Confirm now, Ongoing, Upcoming, Completed, with medals. */}
      {v?.groups.map((grp) => (
        <View key={grp.state} style={{ gap: space[2] }}>
          <Txt v="overline" color={grp.state === 'AWAITING' ? 'alertText' : 'inkMuted'} style={{ marginTop: space[2] }}>{t('wl_cutoff', 'Cut-off')} · {grp.title}</Txt>
          {grp.rounds.map((r) => row(String(r.roundId), r.title, r.medals ? `${r.sub}\n${r.medals}` : r.sub, () => router.push({ pathname: '/results', params: { round: String(r.roundId) } }),
            <View style={{ gap: 4, alignItems: 'flex-end' }}>
              <ToneTag label={r.stateTag.label} tone={r.stateTag.tone} />
              {r.decided ? <ToneTag label={t('wl_res_qualified', 'Qualified')} tone="ok" /> : null}
            </View>, r.pct))}
        </View>
      ))}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], padding: space[4], borderRadius: radius.md, borderWidth: 1.5 },
  track: { height: 6, borderRadius: 3, overflow: 'hidden', marginTop: 4 },
});
