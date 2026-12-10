// Chief · One finished game from GET /history/{id}: result per athlete, every referee's figures per
// form (the review block), and the audit trail. Corrections are made in TMS; the chief can undo a cut-off
// withdraw / no-show recorded by mistake (portal Dec 2026).
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActionSheet } from '@/features/console/ActionSheet';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { ChiefShell } from '@/features/chief/ChiefShell';
import { ToneTag } from '@/features/chief/ToneTag';
import { ReviewTable, TapsPanel } from '@/features/console/panels';
import { usePkSides } from '@/features/judge/sideLayout';
import { api, texts, useSession, useTexts } from '@/live';
import { errorText } from '@/live/errorText';
import { kindName } from '@/live/queueView';
import { cornerName } from '@/live/textFn';
import { athleteFigure, auditLines, canUndoOutcome, catLineOf, gameReason, gameTag, stoppedWord, winnerName } from '@/live/chiefView';
import { usePolled } from '@/live/usePolled';
import { useTheme } from '@/theme/ThemeContext';
import { radius, space } from '@/theme/tokens';
import { Notice } from '@/ui/console';
import { Button, Panel, Txt } from '@/ui/primitives';

export default function GameDetail() {
  return <ChiefShell tab="history"><Detail /></ChiefShell>;
}

const hms = (iso: string | null | undefined) => (iso ? new Date(iso).toTimeString().slice(0, 8) : '');

function Detail() {
  useTexts();
  const router = useRouter();
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const { swapped } = usePkSides();
  const { id, ring } = useLocalSearchParams<{ id: string; ring?: string }>();
  const { data, error, reload } = usePolled(() => api.historyGame(id, ring), 0, [id, ring]);
  const role = useSession().profile?.role ?? 'JUDGE';
  const [undoing, setUndoing] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const t = texts.t;
  const back = <Button label={t('wl_back_hist', '← Back to history')} variant="secondary" onPress={() => (router.canGoBack() ? router.back() : router.replace('/chief/history'))} />;
  if (!data) return <>{back}<Notice text={error} />{error ? <Button label="Try again" variant="secondary" onPress={reload} /> : <Txt v="body" color="inkMuted">{t('wl_loading', 'Loading…')}</Txt>}</>;
  const g = data.game;
  if (!g) return <>{back}<Txt v="body" color="inkMuted">This game is not in the history.</Txt></>;
  const pk = g.kind === 'PK';
  const athletes = [...(g.athletes ?? [])];
  if (pk && swapped) athletes.reverse();
  const tag = gameTag(g, texts.t);
  const reason = gameReason(g, texts.t);
  const win = winnerName(g, t);
  const lines = auditLines(data.audit);

  return (
    <>
      <View style={styles.head}>
        {back}
        <View style={{ flex: 1, minWidth: 220 }}>
          <Txt v="title" style={{ fontSize: 24 }} numberOfLines={2}>{g.gameNo} · {g.label}</Txt>
          <Txt v="caption" color="inkMuted">{[g.ring ? `${texts.t('ring', 'Ring')} ${g.ring}` : null, catLineOf(g), kindName(pk ? 'PK' : 'CUTOFF', texts.t), g.roundName, g.stopped ? stoppedWord(g, texts.t) : null, g.finishedAt ? `finished ${hms(g.finishedAt)}` : null].filter(Boolean).join(' · ')}</Txt>
          {reason ? <Txt v="caption">{reason}</Txt> : null}
        </View>
        <ToneTag label={tag.label} tone={tag.tone} />
      </View>
      <Notice text={msg?.text ?? null} tone={msg?.ok ? 'ok' : 'alert'} />
      {canUndoOutcome(g, role) ? <Button label={t('wl_undo_btn', 'Undo (put the athlete back)')} variant="secondary" onPress={() => setUndoing(true)} style={{ alignSelf: 'flex-start' }} /> : null}
      {undoing ? (
        <ActionSheet
          title={t('wl_undo_q', 'Undo this withdraw / no-show?')}
          text={t('wl_undo_text', 'The athlete is put back in the game and it returns to the ring. The reason is kept in the audit.')}
          reason={t('reason', 'Reason')} reasonRequired okLabel={t('wl_undo_ok', 'Undo')} danger
          onClose={() => setUndoing(false)}
          onConfirm={(reason) => {
            setUndoing(false);
            api.undoOutcome(g.gameId, reason, g.ring ?? ring).then(
              (x) => { setMsg({ ok: true, text: x?.plays === 'AFTER_CURRENT' ? t('wl_undo_after', 'Another game is being scored: this game plays right after it') : t('wl_undo_done', 'Game is back in the queue') }); reload(); },
              (e: unknown) => setMsg({ ok: false, text: errorText(e, t) }),
            );
          }}
        />
      ) : null}
      {win ? <Txt v="heading" color="goldText">{texts.t('wl_winner_is', 'Winner: {name}', { name: win })}</Txt> : null}
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: space[4] }}>
        {athletes.map((a) => {
          const blue = a.corner !== 'RED';
          const fig = athleteFigure(g, a, texts.t);
          return (
            <View key={a.corner + a.entryId} style={[styles.card, { flex: 1, backgroundColor: c.surface, borderColor: blue ? c.chung : c.hong, borderWidth: g.winner === a.corner ? 2.5 : 1.5 }]}>
              <Txt v="overline" color={blue ? 'chungText' : 'hongText'}>{a.corner === 'SOLO' ? `${cornerName(t, 'SOLO')} ${a.entryId}` : cornerName(t, a.corner)}</Txt>
              <Txt v="title" style={{ fontSize: 22, color: blue ? c.chungText : c.hongText }} numberOfLines={1}>{a.name}</Txt>
              {a.team ? <Txt v="caption" color="inkMuted">{a.team}</Txt> : null}
              <Txt v="scoreXl" style={{ fontSize: 40, lineHeight: 42 }}>{fig.total}</Txt>
              {fig.rank ? <Txt v="caption" color="inkMuted">{fig.rank}</Txt> : null}
            </View>
          );
        })}
      </View>
      {data.review ? (
        <Panel>
          <Txt v="overline" color="inkMuted">{t('wl_ref_figures', 'Judge figures')}</Txt>
          {data.review.forms.map((f) => <ReviewTable key={f.formNo} name={`${t('wl_form_n', 'Form {n}', { n: f.formNo })}${f.name ? ` · ${f.name}` : ''}`} athletes={f.athletes} />)}
        </Panel>
      ) : null}
      {data.review ? <TapsPanel forms={data.review.forms} /> : null}
      <Txt v="heading" style={{ marginTop: space[2] }}>{t('audit', 'Audit')}</Txt>
      <View style={[styles.card, { backgroundColor: c.surface, borderColor: c.hairline, borderWidth: 1, gap: 0, paddingVertical: space[2] }]}>
        {lines.length === 0 ? <Txt v="caption" color="inkMuted">{t('wl_no_audit', 'No audit rows.')}</Txt> : lines.map((a, i) => (
          <View key={`${a.at}-${i}`} style={[styles.audit, i > 0 && { borderTopWidth: 1, borderTopColor: c.hairline }]}>
            <Txt v="scoreMd" style={{ width: 84, fontSize: 17 }}>{hms(a.at)}</Txt>
            <Txt v="body" style={{ flex: 1 }}>{a.text}</Txt>
          </View>
        ))}
      </View>
      <Txt v="caption" color="inkMuted">Corrections are made in TMS.</Txt>
    </>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: space[3], flexWrap: 'wrap' },
  card: { borderRadius: radius.lg, padding: space[4], gap: space[2] },
  audit: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingVertical: 10, paddingHorizontal: space[2] },
});
