// Live status: proves the API connection end to end until the work screens move to the API
// (Plans 2 and 3). Shows who is signed in, the link, the current game, the seats, the queue and
// the outbox. Stays afterwards as a diagnostics page reachable from Device connection.
import { Redirect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFreeOrientation } from '@/hooks/useFreeOrientation';
import { DevicePrefs } from '@/ui/DevicePrefs';
import { session, texts, useLive, useOutbox, useRingNeeded, useSession, useTexts } from '@/live';
import { useTheme } from '@/theme/ThemeContext';
import { radius, space } from '@/theme/tokens';
import { confirm } from '@/ui/confirm';
import { Button, Txt } from '@/ui/primitives';


export default function RingStatus() {
  useFreeOrientation();
  const router = useRouter();
  const { c } = useTheme();
  const sess = useSession();
  const live = useLive();
  const box = useOutbox();
  const need = useRingNeeded();
  useTexts(); // draw again when the language changes
  const t = texts.t;

  useEffect(() => { if (need.needed) router.replace('/rings'); }, [need.needed, router]);
  if (sess.status === 'booting') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.ground }}>
        <ActivityIndicator color={c.gold} />
      </View>
    );
  }
  if (sess.status === 'signedOut' || !sess.profile) return <Redirect href="/sign-in" />;

  async function signOut() {
    const yes = await confirm({
      title: t('wl_so_q', 'Sign out?'),
      message: t('wl_so_text', 'You will leave your ring and seat and need your PIN to sign in again. Send your scores first.'),
      ok: t('sign_out', 'Sign out'),
      cancel: t('cancel', 'Cancel'),
      destructive: true,
    });
    if (yes) { await session.logout(); router.replace('/sign-in'); }
  }

  const p = sess.profile;
  const st = live.state;
  const cur = st?.current;
  const row = (k: string, v: string | number | null | undefined) => (
    <View style={styles.kv} key={k}><Txt v="caption" color="inkMuted" style={{ width: 150 }}>{k}</Txt><Txt v="label" style={{ flex: 1 }}>{v == null || v === '' ? '—' : String(v)}</Txt></View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.ground }}>
      <StatusBar style="light" />
      <ScrollView contentContainerStyle={styles.body}>
        {/* Title on its own line, the actions under it: side by side on a phone they squeezed the
            title to a letter per line. Online / offline is on the work screen's top bar, not here. */}
        <View style={styles.head}>
          <Button label={`‹  ${t('back', 'Back')}`} variant="secondary" onPress={() => (router.canGoBack() ? router.back() : router.replace('/judge'))} />
          <Txt v="title" style={{ flex: 1, minWidth: 160 }}>{t('wl_tab_ring', 'Ring {ring}', { ring: p.ring ?? '' })}{p.seat ? ` · ${t('wl_judge_n', 'Judge {n}', { n: p.seat })}` : ''}</Txt>
        </View>
        <View style={styles.actions}>
          <Button label={t('wl_ring_seat', 'Ring / seat')} variant="secondary" onPress={() => router.push('/rings')} />
          <Button label={t('sign_out', 'Sign out')} icon="signout" variant="secondary" onPress={() => { void signOut(); }} />
        </View>

        <DevicePrefs />

        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.hairline }]}>
          <Txt v="overline" color="inkMuted">{t('signed_in_as', 'Signed in as')}</Txt>
          {row('Name', p.name)}
          {row('Role', t(`role_${p.role}`, p.role))}
          {row('Tournament', p.tournament.name)}
          {row(t('date', 'Date'), p.date)}
        </View>

        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.hairline }]}>
          <Txt v="overline" color="inkMuted">Current game</Txt>
          {!st ? <Txt v="body" color="inkMuted">{t('wl_loading', 'Loading…')}</Txt> : !cur ? <Txt v="body" color="inkMuted">{t('wl_no_game_mat', 'No game on the mat')}</Txt> : (
            <>
              {row(t('game', 'Game'), `${cur.gameNo} (${cur.gameId})`)}
              {row('Kind', `${cur.kind}${cur.free ? ' · Freestyle' : ''} · ${cur.method}`)}
              {row('Stage', `${cur.stage}${cur.waiting ? ` · ${cur.waiting}` : ''}`)}
              {row('Scoring open', cur.scoringOpen ? 'yes' : 'no')}
              {row(t('form', 'Form'), `${t('form_of', 'Form {n} of {m}', { n: cur.formNo ?? '—', m: cur.forms.length })} · ${cur.forms.find((f) => f.formNo === cur.formNo)?.name ?? ''}`)}
              {row(t('clock', 'Clock'), cur.clock ? `${cur.clock.state} · ${cur.clock.remainingMs != null ? Math.ceil(cur.clock.remainingMs / 1000) + ' s left' : Math.floor(cur.clock.elapsedMs / 1000) + ' s'}` : null)}
              {row('Athletes', cur.athletes.map((a) => `${a.corner} ${a.name}${a.team ? ` (${a.team})` : ''}`).join(' · '))}
              {cur.my ? row('My score', cur.my.sent ? 'sent' : cur.my.draft?.length ? 'draft saved' : 'not started') : null}
              {cur.submissions ? row(t('stage_JUDGES_SENT', 'Judges sent'), `${cur.submissions.sent} / ${cur.submissions.total}`) : null}
            </>
          )}
        </View>

        {st?.seats?.length ? (
          <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.hairline }]}>
            <Txt v="overline" color="inkMuted">Seats</Txt>
            {st.seats.map((s) => row(`J${s.seat}`, `${s.online ? t('wl_op_online', 'online') : t('wl_op_offline', 'offline')}${s.status ? ` · ${s.status}` : ''}${s.unsent ? ` · ${t('tile_unsent', '{n} unsent', { n: s.unsent })}` : ''}${s.device ? ` · ${s.device}` : ''}`))}
          </View>
        ) : null}

        <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.hairline }]}>
          <Txt v="overline" color="inkMuted">Queue and outbox</Txt>
          {row(t('wl_previous', 'Previous'), st?.previous?.length ?? 0)}
          {row(t('wl_next', 'Next'), (st?.next ?? st?.queue ?? []).map((g) => g.gameNo).join(', '))}
          {row('Display mode', st?.display?.mode)}
          {row('Scores waiting to send', box.jobs.length)}
          {row('State version', st?.version)}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  body: { padding: space[5], gap: space[4], maxWidth: 900, width: '100%', alignSelf: 'center' },
  head: { flexDirection: 'row', alignItems: 'center', gap: space[3], flexWrap: 'wrap' },
  actions: { flexDirection: 'row', gap: space[3], flexWrap: 'wrap' },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: space[4], gap: 6 },
  kv: { flexDirection: 'row', gap: space[3], alignItems: 'baseline' },
});
