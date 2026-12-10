// Chief · All rings: one card per ring from GET /rings/overview (every 3 s): state, current game,
// games done and left, who is online, and "Open this ring" (claims the ring, then the console).
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { ChiefShell } from '@/features/chief/ChiefShell';
import { afterClaim, api, session, texts, useSession, useTexts } from '@/live';
import { errorText } from '@/live/errorText';
import { overviewCards, type RingCard, type Tone } from '@/live/chiefView';
import { usePolled } from '@/live/usePolled';
import { useTheme } from '@/theme/ThemeContext';
import { radius, space } from '@/theme/tokens';
import { confirm } from '@/ui/confirm';
import { Notice } from '@/ui/console';
import { Button, Icon, Txt } from '@/ui/primitives';

export default function AllRings() {
  return <ChiefShell tab="rings"><Rings /></ChiefShell>;
}

function Rings() {
  useTexts();
  const t = texts.t;
  const router = useRouter();
  const p = useSession().profile;
  const { width } = useWindowDimensions();
  const { data, error } = usePolled(() => api.overview(), 3000, []);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const cols = width >= 1100 ? 3 : width >= 700 ? 2 : 1;

  async function open(ring: string) {
    if (p?.ring && p.ring.toUpperCase() !== ring.toUpperCase()) {
      const where = (r: string) => `${t('ring', 'Ring')} ${r}`;
      const yes = await confirm({ title: t('wl_chg_q', 'Change ring or seat?'), message: t('wl_chg_text', 'You will leave {from} and take {to}. Send or discard any score you are entering first.', { from: where(p.ring), to: where(ring) }), ok: t('wl_chg_ok', 'Change'), cancel: t('cancel', 'Cancel') });
      if (!yes) return;
    }
    setBusy(ring); setErr(null);
    try {
      if (!p?.ring || p.ring.toUpperCase() !== ring.toUpperCase()) { await session.claim(ring); afterClaim(); }
      router.dismissTo('/referee');
    } catch (e) {
      if (!session.handleError(e)) setErr(errorText(e, t));
    } finally {
      setBusy(null);
    }
  }

  const cards = data ? overviewCards(data, p?.ring ?? null, texts.t) : [];
  return (
    <>
      <View style={{ gap: 2 }}>
        <Txt v="title" style={{ fontSize: 26 }}>{t('wl_tab_all', 'All rings')}</Txt>
        <Txt v="caption" color="inkMuted">{data ? data.date : t('wl_loading', 'Loading…')}</Txt>
      </View>
      <Notice text={err ?? (error && !data ? error : null)} />
      <View style={styles.grid}>
        {cards.map((rc) => (
          <View key={rc.ring} style={{ width: cols === 1 ? '100%' : `${100 / cols - 2}%`, flexGrow: 1 }}>
            <Card rc={rc} busy={busy === rc.ring} disabled={!!busy} onOpen={() => void open(rc.ring)} onHistory={() => router.push({ pathname: '/chief/history', params: { ring: rc.ring } })} />
          </View>
        ))}
      </View>
      {data && !cards.length ? <Txt v="body" color="inkMuted">{t('wl_no_rings', 'No ring has games on {date}.', { date: data.date })}</Txt> : null}
    </>
  );
}

function Card({ rc, busy, disabled, onOpen, onHistory }: { rc: RingCard; busy: boolean; disabled: boolean; onOpen: () => void; onHistory: () => void }) {
  const { c } = useTheme();
  const tx = texts.t;
  const tone: Record<Tone, { bg: string; fg: string }> = {
    ok: { bg: c.okSoft, fg: c.okText }, warn: { bg: c.goldSoft, fg: c.goldText }, bad: { bg: c.alertSoft, fg: c.alertText }, idle: { bg: 'transparent', fg: c.inkMuted },
  };
  const t = tone[rc.tone];
  const op = rc.operator === 'online' ? { text: tx('wl_op_online', 'online'), color: 'okText' as const } : rc.operator === 'offline' ? { text: tx('wl_op_offline', 'offline'), color: 'alertText' as const } : { text: tx('wl_op_none2', 'none'), color: 'inkMuted' as const };
  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: rc.mine ? c.gold : c.hairline }]}>
      <View style={styles.head}>
        <Txt v="title" style={{ fontSize: 24 }}>{tx('ring', 'Ring')} {rc.ring}</Txt>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {rc.tie ? <View style={[styles.pill, { backgroundColor: c.alertSoft, borderColor: c.alertSoft }]}><Txt v="overline" color="alertText" style={{ fontSize: 10 }}>{tx('wl_tie', 'Tie')}</Txt></View> : null}
          <View style={[styles.pill, { backgroundColor: t.bg, borderColor: rc.tone === 'idle' ? c.controlBorder : t.bg }]}>
            {rc.tone === 'ok' ? <View style={[styles.dot, { backgroundColor: c.ok }]} /> : null}
            <Txt v="overline" color={t.fg} style={{ fontSize: 10 }}>{rc.state}</Txt>
          </View>
        </View>
      </View>
      {rc.game ? <Txt v="label" numberOfLines={1}>{rc.game}</Txt> : null}
      <Txt v="caption" color="inkMuted" numberOfLines={1}>{rc.detail}</Txt>
      <View style={[styles.track, { backgroundColor: c.surfaceSunken }]} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: rc.pct }}>
        <View style={{ width: `${rc.pct}%`, height: '100%', backgroundColor: c.ok, borderRadius: 4 }} />
      </View>
      <View style={styles.who}>
        <Icon name="flag" size={14} color={c[op.color]} />
        <Txt v="caption" color="inkMuted" style={{ flex: 1 }}>{tx('wl_ov_stats', 'Done {d} · left {l} · operator {op} · judges {a}/{b} online', { d: rc.done, l: rc.left, op: op.text, a: rc.judgesOnline, b: rc.judgesSignedIn })}</Txt>
      </View>
      <View style={{ flexDirection: 'row', gap: space[2] }}>
        <View style={{ flex: 1 }}><Button label={busy ? '…' : tx('wl_open_ring', 'Open this ring')} icon="chevron" variant={rc.mine ? 'primary' : 'secondary'} size="lg" block disabled={disabled} onPress={onOpen} /></View>
        <Button icon="list" accessibilityLabel={`${tx('wl_tab_hist', 'History')} ${tx('ring', 'Ring')} ${rc.ring}`} variant="secondary" size="lg" onPress={onHistory} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space[4] },
  card: { borderRadius: radius.lg, borderWidth: 1.5, padding: space[5], gap: space[3] },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space[2] },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 24, borderRadius: 12, borderWidth: 1 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  who: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
