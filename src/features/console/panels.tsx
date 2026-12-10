// Read-only panels of the console: judge tiles, the judge board and the provisional result.
import { usePkSides } from '@/features/judge/sideLayout';
import { useState } from 'react';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import type { ActionResult, ReviewAthlete, ReviewForm, ReviewJudge } from '@/api/types';
import { api, texts, useTexts } from '@/live';
import type { PlanCard } from '@/live/queueView';
import { ToneTag } from '@/features/chief/ToneTag';
import { cornerName } from '@/live/textFn';
import type { BoardColumn, BoardRow, ConsoleView, SeatStatus } from '@/live/consoleView';
import { hasTaps, tapLines } from '@/live/tapsView';
import { useTheme } from '@/theme/ThemeContext';
import { radius, space } from '@/theme/tokens';
import { JudgeStatusGrid, type JudgeState } from '@/ui/officials';
import { Button, Panel, Txt } from '@/ui/primitives';
import type { AskFn } from './sheets';
import type { RunFn } from './useConsoleLive';

const JUDGE_STATE: Record<SeatStatus, JudgeState> = { SENT: 'sent', DRAFT: 'scoring', WAITING: 'waiting', OFFLINE: 'offline', EMPTY: 'offline' };

export function JudgeTiles({ v, onSeat }: { v: ConsoleView; onSeat: (seat: number) => void }) {
  useTexts();
  if (!v.seats.length) return null;
  const t = texts.t;
  return (
    <Panel>
      <Txt v="overline" color="inkMuted">{t('wl_referees2', 'Judges · ready {r} · sent {s} · tap a tile for options', { r: `${v.readyCount}/${v.seats.length}`, s: `${v.sentCount}/${v.seatCount}` })}</Txt>
      <JudgeStatusGrid
        chipWidth={112}
        judges={v.seats.map((s) => ({ no: s.seat, state: JUDGE_STATE[s.status], label: s.base, detail: s.totals ?? (s.unsent ? t('tile_unsent', '{n} unsent', { n: s.unsent }) : undefined) }))}
        onPress={onSeat}
      />
    </Panel>
  );
}

const struck = { textDecorationLine: 'line-through' as const };

function BoardCell({ r, free, big }: { r: BoardRow; free: boolean; big: boolean }) {
  const { c } = useTheme();
  const t = texts.t;
  const lab = free ? t('wl_tech_short', 'TECH') : t('wl_acc_short', 'ACC');
  const why = (x: 'HIGH' | 'LOW') => (x === 'HIGH' ? t('wl_high', 'HIGH') : t('wl_low', 'LOW'));
  const bg = r.state === 'DRAFT' ? c.goldSoft : r.state === 'SENT' ? c.okSoft : 'transparent';
  const fs = big ? 22 : 15;
  if (r.state === 'NONE') {
    const none = r.seatStatus === 'EMPTY' || r.seatStatus === 'OFFLINE';
    return (
      <View style={[styles.cell, { borderColor: c.hairline }]}>
        <Txt v="label" style={{ width: 36, fontSize: fs }}>J{r.seat}</Txt>
        <Txt v="caption" color="inkMuted" style={{ flex: 1, fontSize: big ? 18 : 12 }}>{none ? t('wl_no_device', 'No device') : t('j_WAITING', 'Waiting')}</Txt>
      </View>
    );
  }
  return (
    <View style={[styles.cell, { borderColor: c.hairline, backgroundColor: bg }]}>
      <Txt v="label" style={{ width: 36, fontSize: fs }}>J{r.seat}</Txt>
      <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', columnGap: 10 }}>
        <Txt v="caption" style={{ fontSize: big ? 18 : 12 }}>{lab} <Txt v="caption" style={[{ fontSize: big ? 18 : 12 }, r.offAcc && struck]}>{r.accuracy ?? '–'}</Txt>{r.accWhy ? <Txt v="overline" color="alertText" style={{ fontSize: big ? 13 : 9 }}> {why(r.accWhy)}</Txt> : null}</Txt>
        <Txt v="caption" style={{ fontSize: big ? 18 : 12 }}>{t('wl_pres_short', 'PRES')} <Txt v="caption" style={[{ fontSize: big ? 18 : 12 }, r.offPres && struck]}>{r.presentation ?? '–'}</Txt>{r.presWhy ? <Txt v="overline" color="alertText" style={{ fontSize: big ? 13 : 9 }}> {why(r.presWhy)}</Txt> : null}</Txt>
      </View>
      <Txt v="scoreMd" style={[{ fontSize: big ? 28 : 18 }, r.offTotal && struck]}>{r.total ?? '–'}</Txt>
      {r.excluded ? <Txt v="overline" color="alertText" style={{ fontSize: 10 }}>{why(r.excluded)}</Txt> : null}
    </View>
  );
}

function BoardColumnView({ col, free, big }: { col: BoardColumn; free: boolean; big: boolean }) {
  const { c } = useTheme();
  const t = texts.t;
  const tint = col.corner === 'BLUE' ? c.chungSoft : col.corner === 'RED' ? c.hongSoft : c.surfaceRaised;
  return (
    <View style={[styles.col, { borderColor: c.hairline }]}>
      <View style={[styles.colHead, { backgroundColor: tint }]}>
        <Txt v="label" numberOfLines={1} style={{ fontSize: big ? 22 : 15 }}>{col.corner === 'SOLO' ? col.name : `${cornerName(t, col.corner)} · ${col.name}`}</Txt>
        {col.team ? <Txt v="caption" color="inkMuted" numberOfLines={1}>{col.team}</Txt> : null}
      </View>
      {col.rows.map((r) => <BoardCell key={r.seat} r={r} free={free} big={big} />)}
      <View style={styles.avg}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt v="caption" color="inkMuted" style={{ fontSize: big ? 18 : 12 }}>{t('wl_bd_avg', 'Average of counted scores')}</Txt>
          {col.accAverage != null && col.presAverage != null ? (
            <Txt v="caption" color="inkMuted" numberOfLines={1} style={{ fontSize: big ? 16 : 11 }}>{free ? t('wl_tech_short', 'TECH') : t('wl_acc_short', 'ACC')} {col.accAverage} · {t('wl_pres_short', 'PRES')} {col.presAverage}</Txt>
          ) : null}
        </View>
        <Txt v="scoreMd" style={{ fontSize: big ? 32 : 20 }}>{col.average ?? '—'}</Txt>
      </View>
    </View>
  );
}

export function JudgeBoard({ v }: { v: ConsoleView }) {
  const { c } = useTheme();
  useTexts();
  const t = texts.t;
  const [full, setFull] = useState(false);
  const { swapped } = usePkSides();
  if (!v.board.length || !v.seats.length) return null;
  // Same left/right as the athlete plates (PK swap sides).
  const board = v.kind === 'PK' && swapped ? [...v.board].reverse() : v.board;
  const cols = (big: boolean) => (
    <View style={styles.cols}>{board.map((col) => <BoardColumnView key={col.corner + col.name} col={col} free={v.free} big={big} />)}</View>
  );
  return (
    <Panel>
      <View style={styles.head}>
        <Txt v="overline" color="inkMuted">{t('wl_bd_title', 'Score sheet')} · {t('wl_form_n', 'Form {n}', { n: v.formNo })}</Txt>
        <Button label={t('wl_bd_full', 'Full screen')} variant="secondary" onPress={() => setFull(true)} />
      </View>
      {cols(false)}
      {v.dropped ? <Txt v="caption" color="inkMuted">{t('wl_dropped_legend', 'Struck-through scores are dropped (highest and lowest) and not counted. The average uses the scores that count.')}</Txt> : null}
      {full ? (
        <Modal visible animationType="none" onRequestClose={() => setFull(false)} supportedOrientations={['portrait', 'landscape']}>
          <View style={{ flex: 1, backgroundColor: c.ground, padding: space[4], gap: space[3] }}>
            <View style={styles.head}>
              <Txt v="heading">{t('wl_bd_title', 'Score sheet')} · {t('wl_form_n', 'Form {n}', { n: v.formNo })}</Txt>
              <Button label={t('wl_bd_close', 'Close')} icon="close" variant="secondary" onPress={() => setFull(false)} />
            </View>
            <ScrollView contentContainerStyle={{ flexGrow: 1 }}>{cols(true)}</ScrollView>
          </View>
        </Modal>
      ) : null}
    </Panel>
  );
}

function SuggestionLine({ suggested }: { suggested: 'BLUE' | 'RED' | 'TIE' | 'NONE' }) {
  const t = texts.t;
  const text = suggested === 'BLUE' ? t('wl_suggested', 'Suggested winner: {name}', { name: t('wl_blue_full', 'CHUNG (Blue)') })
    : suggested === 'RED' ? t('wl_suggested', 'Suggested winner: {name}', { name: t('wl_red_full', 'HONG (Red)') })
      : suggested === 'TIE' ? t('wl_tie_chief', 'Tie. Only the RIC can decide.') : t('wl_no_scores', 'No scores yet.');
  return <Txt v="label" color="goldText">{text}</Txt>;
}

function JudgeTotal({ j }: { j: ReviewJudge | undefined }) {
  const t = texts.t;
  if (!j) return <Txt v="caption" color="inkMuted" style={styles.jcol}>–</Txt>;
  return (
    <View style={styles.jcol}>
      <Txt v="caption" style={j.counted ? undefined : struck}>{j.total}</Txt>
      {j.excluded ? <Txt v="overline" color="alertText" style={{ fontSize: 9 }}>{j.excluded === 'HIGH' ? t('wl_high', 'HIGH') : t('wl_low', 'LOW')}</Txt> : null}
    </View>
  );
}

/** Deduction taps: what each referee tapped and undid per deduction. Hidden until asked; shown only
 *  when some referee has a tap record. Used by the console and the History game detail. */
export function TapsPanel({ forms, open: startOpen = false }: { forms: ReviewForm[] | null | undefined; open?: boolean }) {
  const { c } = useTheme();
  const [open, setOpen] = useState(startOpen);
  useTexts();
  if (!hasTaps(forms)) return null;
  const lines = tapLines(forms, texts.t);
  return (
    <Panel>
      <Button label={open ? texts.t('wl_taps_hide', "Hide judges' scores") : texts.t('wl_taps_show', "View judges' scores")} variant="secondary" onPress={() => setOpen((o) => !o)} style={{ alignSelf: 'flex-start' }} />
      {open ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View>
            <View style={styles.trow}>
              <Txt v="caption" color="inkMuted" style={styles.tref}>{texts.t('wl_taps_ref', 'Judge')}</Txt>
              <Txt v="caption" color="inkMuted" style={styles.tded}>{texts.t('wl_taps_ded', 'Deduction')}</Txt>
              <Txt v="caption" color="inkMuted" style={styles.tnum}>{texts.t('wl_taps_counted', 'Counted')}</Txt>
              <Txt v="caption" color="inkMuted" style={styles.tnum}>{texts.t('wl_taps_taps', 'Tapped')}</Txt>
              <Txt v="caption" color="inkMuted" style={styles.tnum}>{texts.t('wl_taps_undos', 'Undone')}</Txt>
            </View>
            {lines.map((l, i) => l.kind === 'head' ? (
              <Txt key={i} v="label" style={{ paddingTop: space[2], paddingBottom: 2 }}>{l.text}</Txt>
            ) : l.kind === 'score' ? (
              // What the referee sent: a light blue line above that referee's tap lines.
              <View key={i} style={[styles.trow, { borderTopWidth: 2, borderTopColor: 'rgba(59,130,246,0.4)', backgroundColor: 'rgba(59,130,246,0.14)' }]}>
                <Txt v="label" style={styles.tref}>{l.ref}</Txt>
                <Txt v="body" style={{ paddingVertical: 6, paddingRight: 8 }}>{l.text}</Txt>
              </View>
            ) : (
              <View key={i} style={[styles.trow, { borderTopWidth: 1, borderTopColor: c.hairline }]}>
                <Txt v="label" style={styles.tref}>{l.ref}</Txt>
                <Txt v={l.tone === 'total' ? 'label' : 'body'} color={l.tone === 'muted' ? 'inkMuted' : undefined} style={styles.tded}>{l.ded}</Txt>
                <Txt v="body" style={styles.tnum}>{l.counted}</Txt>
                <Txt v="body" style={styles.tnum}>{l.taps}</Txt>
                <Txt v="body" color={l.tone === 'undone' ? 'alertText' : undefined} style={styles.tnum}>{l.undos}</Txt>
              </View>
            ))}
          </View>
        </ScrollView>
      ) : null}
    </Panel>
  );
}

export function ReviewTable({ name, athletes }: { name: string; athletes: ReviewAthlete[] }) {
  const { c } = useTheme();
  useTexts();
  const t = texts.t;
  const seats = [...new Set(athletes.flatMap((a) => a.judges.map((j) => j.seat)))].sort((a, b) => a - b);
  return (
    <View style={{ gap: 4 }}>
      <Txt v="overline" color="inkMuted">{name}</Txt>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View>
          <View style={styles.trow}>
            <Txt v="caption" color="inkMuted" style={styles.ncol}>{t('athlete', 'Athlete')}</Txt>
            {seats.map((s) => <Txt key={s} v="caption" color="inkMuted" style={styles.jcol}>J{s}</Txt>)}
            <Txt v="caption" color="inkMuted" style={styles.jcol}>{t('wl_avg', 'Avg')}</Txt>
          </View>
          {athletes.map((a) => (
            <View key={a.corner + a.name} style={[styles.trow, { borderTopWidth: 1, borderTopColor: c.hairline }]}>
              <Txt v="label" numberOfLines={1} style={styles.ncol}>{a.name}</Txt>
              {seats.map((s) => <JudgeTotal key={s} j={a.judges.find((j) => j.seat === s)} />)}
              <Txt v="scoreMd" style={[styles.jcol, { fontSize: 18 }]}>{a.provisional ?? '—'}</Txt>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

export function Provisional({ v }: { v: ConsoleView }) {
  const { c } = useTheme();
  useTexts();
  const t = texts.t;
  if (!v.pk && !v.reviewForms.length) return null;
  const name = (corner: string) => v.athletes.find((a) => a.corner === corner)?.name ?? cornerName(t, corner);
  return (
    <Panel>
      <Txt v="overline" color="inkMuted">{t('wl_prov_result', 'Provisional result · not released')}</Txt>
      {v.pk ? (
        <>
          <View style={styles.cols}>
            {v.pk.athletes.map((a) => (
              <View key={a.corner} style={[styles.pkCard, { backgroundColor: a.corner === 'BLUE' ? c.chungSoft : c.hongSoft, borderColor: c.hairline }]}>
                <Txt v="label" numberOfLines={1}>{cornerName(t, a.corner)} · {name(a.corner)}</Txt>
                <Txt v="scoreHero" style={{ fontSize: 40 }}>{a.total ?? '–'}</Txt>
                <Txt v="caption" color="inkMuted">{v.free ? t('wl_tech_short', 'TECH') : t('wl_acc_short', 'ACC')} {a.accuracy ?? '–'} · {t('wl_pres_short', 'PRES')} {a.presentation ?? '–'}</Txt>
              </View>
            ))}
          </View>
          <SuggestionLine suggested={v.pk.suggested} />
        </>
      ) : null}
      {v.reviewForms.map((f) => <ReviewTable key={f.formNo} name={`${t('wl_form_n', 'Form {n}', { n: f.formNo })}${f.name ? ` · ${f.name}` : ''}`} athletes={f.athletes} />)}
    </Panel>
  );
}

/** Release, declare, walkover, no-show, forms and more actions. */
export function ActionsPanel({ v, run, ask, busy, onWalkover, onMore, onForms, onRematch, onGameForms, onRoundForms }: {
  v: ConsoleView; run: RunFn; ask: AskFn; busy: boolean; onWalkover: () => void; onMore: () => void; onForms: () => void; onRematch: () => void;
  onGameForms: () => void; onRoundForms: () => void;
}) {
  useTexts();
  const t = texts.t;
  const act = v.actions;
  const gameId = v.gameId;
  if (!gameId) return null;
  const blue = v.athletes.find((a) => a.corner === 'BLUE');
  const red = v.athletes.find((a) => a.corner === 'RED');
  const declare = (winner: 'BLUE' | 'RED') => {
    const name = (winner === 'BLUE' ? blue : red)?.name ?? winner;
    const sug = v.declare?.suggested;
    const against = (sug === 'BLUE' || sug === 'RED') && sug !== winner;
    ask({
      title: t('wl_declare_q', 'Declare {name} the winner?', { name }),
      text: `${against ? `${t('wl_not_higher', 'This is NOT the higher score.')} ` : ''}${t('wl_declare_text', 'This moves the winner on and cannot be undone here.')}`,
      reason: t('reason', 'Reason'),
      reasonRequired: against,
      okLabel: t('wl_declare_ok', 'Declare winner'),
      go: (reason) => void run('Declare', () => api.declare(gameId, winner, reason), t('wl_declared', 'Winner declared')),
    });
  };
  const noShow = () => ask({
    title: t('wl_ns_q', 'Record a no-show?'),
    text: t('wl_ns_text', 'For an athlete who has not performed at all. The ring moves to the next game.'),
    reason: t('reason', 'Reason'), reasonRequired: true, okLabel: t('wl_ns_ok', 'No-show'),
    go: (reason) => void run('No-show', () => api.noShow(gameId, reason), t('wl_recorded', 'Recorded')),
  });
  const withdraw = () => ask({
    title: t('wl_wd_q', 'Withdraw this athlete?'),
    text: t('wl_wd_text', 'The athlete cannot continue. Scores already released stay on record, the forms left are marked Withdrawn, and the athlete gets no rank. The ring moves to the next game.'),
    reason: t('reason', 'Reason'), reasonRequired: true, okLabel: t('wl_wd_ok', 'Withdraw'), danger: true,
    go: (reason) => void run('Withdraw', () => api.withdraw(gameId, reason), t('wl_recorded', 'Recorded')),
  });
  const release = () => ask({
    title: t('wl_release_q', 'Release the result?'),
    text: t('wl_release_text', 'The result is final once released.'),
    reason: t('reason', 'Reason'),
    okLabel: t('wl_release_ok', 'Release'),
    go: (reason) => void run('Release', () => api.release(gameId, reason), (r) => ((r as ActionResult | undefined)?.outcome === 'TIE_OPEN' ? t('wl_tie_open', 'Tie: the RIC decides') : t('wl_released', 'Released'))),
  });
  const other = act.walkover || act.noshow || act.withdraw || act.release || act.more || act.forms || act.hold || act.gameForms || act.roundForms;
  if (!act.declare && !other) return null;
  return (
    <Panel>
      <Txt v="overline" color="inkMuted">{t('wl_result_h', 'Result')}</Txt>
      {act.declare && v.declare?.waitForChief ? (
        <Txt v="label" color="goldText">{t('wl_tie_wait', 'Waiting for the RIC to decide the tie.')}</Txt>
      ) : act.declare ? (
        <>
        {v.declare?.rematchForms ? (
          <View style={[styles.cols, { alignItems: 'center' }]}>
            <Txt v="label" color="goldText" style={{ flex: 1, minWidth: 220 }}>{t('wl_tie_pk_h', 'Tie: choose the winner (RIC only)')}</Txt>
            <Button label={t('wl_tie_rematch', 'Order a rematch')} variant="secondary" disabled={busy || !v.declare.rematchForms.length} onPress={onRematch} />
          </View>
        ) : null}
        <View style={styles.cols}>
          {([['BLUE', blue], ['RED', red]] as const).map(([corner, a]) => (
            <Button key={corner} variant={corner === 'BLUE' ? 'chung' : 'hong'} size="lg" disabled={busy || !a}
              label={`${t('wl_declare', 'Declare {name}', { name: a?.name ?? corner })}${v.declare?.suggested === corner ? ' ★' : ''}`} onPress={() => declare(corner)} style={{ flex: 1, minWidth: 200 }} />
          ))}
        </View>
        </>
      ) : null}
      <View style={styles.cols}>
        {act.release ? <Button label={act.release.label} icon="check" disabled={busy} onPress={release} /> : null}
        {act.walkover ? <Button label={act.walkover.label} variant="secondary" disabled={busy} onPress={onWalkover} /> : null}
        {act.noshow ? <Button label={act.noshow.label} variant="secondary" disabled={busy} onPress={noShow} /> : null}
        {act.withdraw ? <Button label={act.withdraw.label} variant="secondary" disabled={busy} onPress={withdraw} /> : null}
        {act.forms ? <Button label={act.forms.label} variant="secondary" disabled={busy} onPress={onForms} /> : null}
        {act.gameForms ? <Button label={act.gameForms.label} variant="secondary" disabled={busy} onPress={onGameForms} /> : null}
        {act.roundForms ? <Button label={act.roundForms.label} variant="secondary" disabled={busy} onPress={onRoundForms} /> : null}
        {act.hold ? <Button label={act.hold.label} icon="pause" variant="secondary" disabled={busy} onPress={() => askHold(ask, run, gameId)} /> : null}
        {act.more ? <Button label={act.more.label} variant="secondary" icon="sliders" disabled={busy} onPress={onMore} /> : null}
      </View>
    </Panel>
  );
}

/** Tied athletes, and what the chief or operator can do about it. */
export function TiePanel({ v, busy, onWinner, onRematch }: { v: ConsoleView; busy: boolean; onWinner: () => void; onRematch: () => void }) {
  const { c } = useTheme();
  useTexts();
  const t = texts.t;
  const tie = v.tie;
  if (!tie) return null;
  if (tie.state === 'RESOLVED') {
    return <Panel><Txt v="label" color="okText">{t('wl_tie_resolved', 'The RIC has decided the tie. You can release the result.')}</Txt></Panel>;
  }
  return (
    <Panel>
      <Txt v="overline" color="inkMuted">{t('wl_tie', 'Tie')}</Txt>
      <View>
        <View style={styles.trow}>
          <Txt v="caption" color="inkMuted" style={styles.ncol}>{t('athlete', 'Athlete')}</Txt>
          <Txt v="caption" color="inkMuted" style={styles.jcol}>{t('res_rank', 'Rank')}</Txt>
          <Txt v="caption" color="inkMuted" style={styles.jcol}>{t('total', 'Total')}</Txt>
        </View>
        {(tie.athletes ?? []).map((a) => (
          <View key={a.entryId} style={[styles.trow, { borderTopWidth: 1, borderTopColor: c.hairline }]}>
            <View style={styles.ncol}>
              <Txt v="label" numberOfLines={1}>{a.name}</Txt>
              {a.team ? <Txt v="caption" color="inkMuted" numberOfLines={1}>{a.team}</Txt> : null}
            </View>
            <Txt v="caption" style={styles.jcol}>{a.rank ?? '–'}</Txt>
            <Txt v="scoreMd" style={[styles.jcol, { fontSize: 18 }]}>{a.total ?? '–'}</Txt>
          </View>
        ))}
      </View>
      {tie.canDecide ? (
        <View style={styles.cols}>
          <Button label={t('wl_tie_pick', 'Choose the winner')} disabled={busy} onPress={onWinner} />
          <Button label={t('wl_tie_rematch', 'Order a rematch')} variant="secondary" disabled={busy || !(tie.forms ?? []).length} onPress={onRematch} />
        </View>
      ) : (
        <Txt v="label" color="goldText">{t('wl_tie_wait', 'Waiting for the RIC to decide the tie.')}</Txt>
      )}
    </Panel>
  );
}

const styles = StyleSheet.create({
  tref: { width: 44 },
  tded: { width: 220 },
  tnum: { width: 72, textAlign: 'right' },
  cell: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8, paddingVertical: 6, borderBottomWidth: 1, minHeight: 40 },
  col: { flex: 1, minWidth: 220, borderWidth: 1, borderRadius: radius.md, overflow: 'hidden' },
  colHead: { padding: 8, gap: 2 },
  cols: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
  avg: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 8 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space[3] },
  pkCard: { flex: 1, minWidth: 160, borderWidth: 1, borderRadius: radius.md, padding: space[3], gap: 2 },
  trow: { flexDirection: 'row', alignItems: 'center', minHeight: 40 },
  ncol: { width: 130 },
  jcol: { width: 56, textAlign: 'center', alignItems: 'center' },
});

/** "This ring by category": every category with its games and how many are left (the queue shows only the next games). */
export function PlanCardView({ plan }: { plan: PlanCard }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: 4 }}>
      <Txt v="overline" color="inkMuted" style={{ fontSize: 10, marginTop: 4 }}>{plan.title}</Txt>
      {plan.rows.map((r, i) => (
        <View key={`${r.key}-${i}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderRadius: radius.md, borderWidth: 1, borderColor: r.now ? c.gold : c.hairline, backgroundColor: r.now ? c.goldSoft : 'transparent', borderLeftWidth: 6, borderLeftColor: r.color }}>
          <Txt v="scoreMd" style={{ width: 32, fontSize: 18 }}>{r.left}</Txt>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt v="label" numberOfLines={2}>{r.cat}</Txt>
            <Txt v="caption" color="inkMuted" numberOfLines={2} style={{ fontSize: 11 }}>{r.sub}</Txt>
          </View>
          <ToneTag label={r.tag.label} tone={r.tag.tone} />
        </View>
      ))}
    </View>
  );
}

/** Put a game on hold (portal Dec 2026): the ring goes on with the next game. */
export function askHold(ask: AskFn, run: RunFn, gameId: string) {
  const t = texts.t;
  ask({
    title: t('wl_hold_q', 'Put this game on hold?'),
    text: t('wl_hold_text', 'The ring goes on with the next game. Use it when the athlete is injured or busy in another bout. The game waits in the Held list.'),
    reason: t('reason', 'Reason'), reasonRequired: true, okLabel: t('wl_hold_ok', 'Hold game'),
    go: (reason) => void run('Hold', () => api.hold(gameId, reason), t('wl_hold_done', 'Game on hold')),
  });
}
