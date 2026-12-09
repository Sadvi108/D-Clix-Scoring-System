// The operator and chief console. `Console` feeds `ConsoleBody` from the live stores;
// `ConsoleBody` is purely presentational so the dev preview can render it from fixtures.
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { ActionResult, Athlete, Corner, DisplayLink, DisplayMode, QueueGame, TimeCheck } from '@/api/types';
import { useFreeOrientation } from '@/hooks/useFreeOrientation';
import { api, texts } from '@/live';
import { fmtUp } from '@/live/clock';
import type { ConsoleView } from '@/live/consoleView';
import type { HeldRow, NextRow } from '@/live/queueView';
import { usePkSides } from '@/features/judge/sideLayout';
import { SidesButton } from '@/ui/DevicePrefs';
import { useTheme } from '@/theme/ThemeContext';
import { radius, space } from '@/theme/tokens';
import { Notice } from '@/ui/console';
import { AthletePlate, MatchBar } from '@/ui/match';
import { Segmented, StepTrack } from '@/ui/officials';
import { Button, Icon, Panel, Txt } from '@/ui/primitives';
import { ActionSheet } from './ActionSheet';
import { ActionsPanel, askHold, JudgeBoard, JudgeTiles, PlanCardView, Provisional, TapsPanel, TiePanel } from './panels';
import { FormsSheet, MoreSheet, SeatSheet, TieSheet, TvLinkSheet, WalkoverSheet, type Ask } from './sheets';
import { useConsoleLive, type RunFn } from './useConsoleLive';

export interface ConsoleBodyProps {
  v: ConsoleView;
  run: RunFn;
  busy: boolean;
  error: string | null;
  notice: string | null;
}

export function Console() {
  useFreeOrientation();
  const m = useConsoleLive();
  return <ConsoleBody v={m.view} run={m.run} busy={m.busy} error={m.error} notice={m.notice} />;
}

const STEPS = [
  { stage: 'ON_MAT', label: 'On mat' },
  { stage: 'SCORING_OPEN', label: 'Scoring' },
  { stage: 'JUDGES_SENT', label: 'Judges sent' },
  { stage: 'WITH_CHIEF', label: 'With chief' },
  { stage: 'RELEASED', label: 'Released' },
];

function steps(stage: string) {
  const at = STEPS.findIndex((s) => s.stage === stage);
  return STEPS.map((s, i) => ({ label: s.label, state: (stage === 'RELEASED' || i < at ? 'done' : i === at ? 'current' : 'todo') as 'done' | 'current' | 'todo' }));
}

const OUTCOME_TAG: Record<string, string> = { RELEASED: 'Released', WITHDRAWN: 'Withdrawn', NO_SHOW: 'No-show', DISQUALIFIED: 'DQ' };
const CORNER_NAME: Record<Corner, string> = { BLUE: 'Blue', RED: 'Red', SOLO: '' };
const DISPLAY: { value: DisplayMode; label: string }[] = [
  // Auto: the venue board follows the ring by itself (call-up, clock, results, ranking).
  { value: 'AUTO', label: 'Auto' },
  { value: 'CALLUP', label: 'Call-up' },
  { value: 'LIVECLOCK', label: 'Live clock' },
  { value: 'RESULT', label: 'Result' },
];

/** A console question; `kind` marks the time warning pair, `keep` gets the reason typed before Back or close. */
type ConsoleAsk = Ask & { kind?: 'timewarn'; initialReason?: string; keep?: (reason: string) => void };

export function ConsoleBody({ v, run, busy, error, notice }: ConsoleBodyProps) {
  const router = useRouter();
  const { c } = useTheme();
  const { width } = useWindowDimensions();
  const wide = width >= 900;
  const [seatNo, setSeatNo] = useState<number | null>(null);
  const [asking, setAsking] = useState<ConsoleAsk | null>(null);
  const [sheet, setSheet] = useState<'walkover' | 'winner' | 'rematch' | 'more' | 'forms' | 'gameForms' | 'roundForms' | null>(null);
  const [tvLink, setTvLink] = useState<DisplayLink | null>(null);
  // A sheet opened for one game never acts on the next one: everything closes when the game changes.
  const [shownGame, setShownGame] = useState(v.gameId);
  if (shownGame !== v.gameId) { setShownGame(v.gameId); setSeatNo(null); setSheet(null); setAsking(null); }
  // The game on screen, for questions opened later (after an action or from Back): never for another game.
  const gameRef = useRef(v.gameId);
  useEffect(() => { gameRef.current = v.gameId; }, [v.gameId]);
  // The latest time check from the ring state: a question reopened later (Back, the button) shows it,
  // and once it is answered (here or on another tablet) an open time warning closes.
  const tcRef = useRef(v.timeCheck);
  useEffect(() => { tcRef.current = v.timeCheck; }, [v.timeCheck]);
  const tcPending = !!v.timeCheck?.pending;
  const wasPending = useRef(tcPending);
  useEffect(() => {
    if (wasPending.current && !tcPending) setAsking((a) => (a?.kind === 'timewarn' ? null : a));
    wasPending.current = tcPending;
  }, [tcPending]);
  // The WAIVE reason typed so far, kept across Back so it is not typed again.
  const waiveRef = useRef<{ id: string; text: string } | null>(null);
  // Close the current sheet first and open the confirmation on the next tick (iOS drops a Modal
  // presented while another is being dismissed).
  const ask = (a: ConsoleAsk) => { setSeatNo(null); setSheet(null); setTimeout(() => setAsking(a), 0); };
  const t = texts.t;
  // Second button or closing the sheet: the question's own No when it has one, else just close.
  const closeAsk = (reason: string) => { const a = asking; setAsking(null); a?.keep?.(reason); a?.no?.(); };
  const sheetCtx = { v, run, ask, onClose: () => setSheet(null) };
  const seatTile = seatNo != null ? v.seats.find((s) => s.seat === seatNo) ?? null : null;
  const gameId = v.gameId;
  const roleLabel = v.role === 'CHIEF' ? 'Chief referee' : 'Ring operator';

  // Stop only stops the timer and the server checks the time (portal Dec 2026): within the time is a
  // notice; over / under time asks whether to apply the penalty, and No asks why (Back asks again).
  // Closing the question counts as No. Nothing opens for a game that is no longer on screen.
  // `fresh`: tc comes straight from the Stop answer, newer than the ring state on screen.
  const timeWarning = (id: string, tc: TimeCheck, fresh = false) => {
    const cur = fresh ? tc : tcRef.current ?? tc;
    if (gameRef.current !== id || !cur?.pending) return;
    const over = cur.result === 'OVER';
    const pen = cur.penalty?.value ?? '';
    const p = { t: fmtUp(cur.elapsedSec * 1000), l: fmtUp(((over ? cur.overAfterSec : cur.underBelowSec) ?? 0) * 1000), f: fmtUp((cur.plannedSec ?? 0) * 1000), a: cur.allowanceSec ?? 0, v: pen };
    ask({
      kind: 'timewarn',
      title: over ? t('wl_tw_over_q', 'Over time') : t('wl_tw_under_q', 'Under time'),
      text: over
        ? t('wl_tw_over_text', 'The performance exceeded the time limit.\nTime {t} · limit {l} (form time {f} + {a} s allowance).\nApply the over time penalty ({v})?', p)
        : t('wl_tw_under_text', 'The performance finished under the minimum time.\nTime {t} · minimum {l}.\nApply the under time penalty ({v})?', p),
      okLabel: t('wl_tw_yes', 'Yes, apply {v}', { v: pen }),
      noLabel: t('wl_tw_no', 'No'),
      danger: true,
      go: () => void run('Time penalty', () => api.timeDecision(id, 'APPLY'), t('wl_tw_applied', 'Time penalty applied')),
      no: () => {
        if (gameRef.current !== id) return;
        ask({
          kind: 'timewarn',
          title: t('wl_tw_noq', 'No penalty: why?'),
          text: t('wl_tw_notext', 'Write the reason no penalty is applied (for example: the operator pressed Stop late).'),
          reason: t('reason', 'Reason'),
          reasonRequired: true,
          initialReason: waiveRef.current?.id === id ? waiveRef.current.text : '',
          keep: (text) => { waiveRef.current = { id, text }; },
          okLabel: t('wl_tw_save', 'Save reason'),
          noLabel: t('wl_tw_back', 'Back'),
          go: (reason) => { waiveRef.current = { id, text: reason }; void run('No time penalty', () => api.timeDecision(id, 'WAIVE', reason), t('wl_tw_waived', 'Recorded: no time penalty')); },
          no: () => timeWarning(id, cur),
        });
      },
    });
  };
  const stopGame = (id: string) => ask({
    title: t('wl_stop_q', 'Stop the timer?'),
    text: t('wl_stop_text', 'The timer stops and the time is checked (over / under time). The judges keep their accuracy / technical scores and then give the presentation score. If you pressed it by mistake you can continue the timer before any judge has sent.'),
    okLabel: t('wl_stop_game', 'Stop game'),
    danger: true,
    go: () => { waiveRef.current = null; void run('Stop', () => api.stop(id), (res) => {
      const tc = (res as ActionResult | undefined)?.current?.timeCheck;
      // The question opens after the notice, on the next tick (like `ask`).
      if (tc?.pending) setTimeout(() => timeWarning(id, tc, true), 0);
      return tc?.result === 'OK' ? t('wl_tw_ok', 'Stopped at {t}: within the time', { t: fmtUp(tc.elapsedSec * 1000) }) : t('wl_game_stopped', 'Timer stopped');
    }); },
  });
  // Stop pressed by mistake: the timer runs on (refused by the server once a judge has sent).
  const continueClock = (id: string) => ask({
    title: t('wl_cont_q', 'Continue the timer?'),
    text: t('wl_cont_text', 'The timer runs on from where it stopped and the judges go back to accuracy / technical. Use this only if Stop was pressed by mistake. A time penalty applied at that Stop is taken off. Not possible once a judge has sent a score.'),
    okLabel: t('wl_continue_clock', 'Continue timer'),
    go: () => void run('Continue', () => api.continueClock(id), t('wl_cont_done', 'Timer continues')),
  });

  const queueRow = (q: QueueGame, part: 'prev' | 'now' | 'next') => {
    const tag = part === 'prev' ? OUTCOME_TAG[q.outcome ?? q.stage ?? ''] ?? q.outcome ?? '' : part === 'now' ? 'Now' : '';
    const winner = part === 'prev' && q.winner ? q.athletes?.find((a) => a.corner === q.winner)?.name ?? CORNER_NAME[q.winner] : null;
    const bad = q.outcome === 'WITHDRAWN' || q.outcome === 'NO_SHOW' || q.outcome === 'DISQUALIFIED';
    return (
      // A finished game opens its History page (referee figures, taps, audit).
      <Pressable key={q.gameId} disabled={part !== 'prev'} accessibilityRole={part === 'prev' ? 'button' : undefined}
        onPress={() => router.push({ pathname: '/chief/game/[id]', params: v.ring ? { id: q.gameId, ring: v.ring } : { id: q.gameId } })}
        style={({ pressed }) => [styles.q, { borderColor: part === 'now' ? c.gold : c.hairline, backgroundColor: part === 'now' ? c.goldSoft : pressed ? c.surfaceRaised : part === 'prev' ? 'transparent' : c.surfaceRaised },
          part === 'now' && v.extras.nowCat ? { borderLeftWidth: 6, borderLeftColor: v.extras.nowCat.color } : null]}>
        <Txt v="scoreMd" color={part === 'prev' ? 'inkMuted' : 'ink'} style={{ width: 52, fontSize: 20 }}>{q.gameNo}</Txt>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt v="label" numberOfLines={1}>{q.label}</Txt>
          {winner ? <Txt v="caption" numberOfLines={1} style={{ fontSize: 11 }}>Winner: {winner}</Txt> : q.roundName ? <Txt v="caption" color="inkMuted" numberOfLines={1} style={{ fontSize: 11 }}>{q.roundName}</Txt> : null}
        </View>
        {tag ? <Txt v="overline" color={bad ? 'alertText' : tag === 'Released' ? 'okText' : part === 'now' ? 'goldText' : 'inkMuted'} style={{ fontSize: 10 }}>{tag}</Txt> : null}
      </Pressable>
    );
  };
  // Coming games (portal Dec 2026): category colour bar, a gap where the category changes, games unheld
  // while another is scored ("Plays after current"), and Hold on a coming cut-off game.
  const nextRow = (q: NextRow) => (
    <View key={q.gameId} style={[styles.q, { borderColor: c.hairline, backgroundColor: c.surfaceRaised, borderLeftWidth: q.cat ? 6 : 1, borderLeftColor: q.cat?.color ?? c.hairline }, q.newCat && { marginTop: 10 }]}>
      <Txt v="scoreMd" style={{ width: 52, fontSize: 20 }}>{q.gameNo}</Txt>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Txt v="label" numberOfLines={1}>{q.label}</Txt>
        {q.sub ? <Txt v="caption" color="inkMuted" numberOfLines={2} style={{ fontSize: 11 }}>{q.sub}</Txt> : null}
        {q.canHold && v.gameId ? <Button label="Hold" variant="secondary" disabled={busy} onPress={() => askHold(ask, run, q.gameId, q.gameNo)} style={{ alignSelf: 'flex-start', minHeight: 34, paddingHorizontal: 12, marginTop: 2 }} /> : null}
      </View>
      {q.pending ? <Txt v="overline" color="goldText" style={{ fontSize: 10 }}>Plays after current</Txt> : null}
    </View>
  );
  const ex = v.extras;
  const heldRow = (h: HeldRow) => (
    <View key={h.gameId} style={[styles.q, { flexDirection: 'column', alignItems: 'stretch', borderColor: c.gold, backgroundColor: c.goldSoft, borderLeftWidth: h.cat ? 6 : 1, borderLeftColor: h.cat?.color ?? c.gold }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Txt v="scoreMd" style={{ width: 44, fontSize: 20 }}>{h.gameNo}</Txt>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Txt v="label" numberOfLines={1}>{h.label}</Txt>
          {h.sub ? <Txt v="caption" color="inkMuted" numberOfLines={2} style={{ fontSize: 11 }}>{h.sub}</Txt> : null}
          {h.reason ? <Txt v="caption" numberOfLines={2} style={{ fontSize: 11 }}>Reason: {h.reason}</Txt> : null}
        </View>
        <Txt v="overline" color="goldText" style={{ fontSize: 10 }}>{h.pending ? 'Plays after current' : 'On hold'}</Txt>
      </View>
      {!h.pending ? (
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
          <Button label="Unhold" variant="secondary" disabled={busy} style={{ minHeight: 34, paddingHorizontal: 12 }} onPress={() => ask({
            title: 'Unhold this game?', text: 'The game goes back to the queue and plays in its turn.', okLabel: 'Unhold game',
            go: () => void run('Unhold', () => api.unhold(h.gameId), (r) => ((r as { outcome?: string } | undefined)?.outcome === 'QUEUED' ? 'Another game is being scored: this game plays right after it' : 'Game is back in the queue')),
          })} />
          <Button label="No-show" variant="secondary" disabled={busy} style={{ minHeight: 34, paddingHorizontal: 12 }} onPress={() => ask({
            title: 'Record a no-show?', text: `Game ${h.gameNo}: for an athlete who has not performed at all.`, reason: 'Reason', reasonRequired: true, okLabel: 'Record no-show',
            go: (reason) => void run('No-show', () => api.noShow(h.gameId, reason), 'Recorded'),
          })} />
          <Button label="Withdraw" variant="secondary" disabled={busy} style={{ minHeight: 34, paddingHorizontal: 12 }} onPress={() => ask({
            title: 'Withdraw the athlete?', text: `Game ${h.gameNo}: the athlete cannot continue and gets no rank.`, reason: 'Reason', reasonRequired: true, okLabel: 'Withdraw', danger: true,
            go: (reason) => void run('Withdraw', () => api.withdraw(h.gameId, reason), 'Recorded'),
          })} />
        </View>
      ) : null}
    </View>
  );
  const unholdAll = () => {
    const ids = ex.held.filter((h) => !h.pending).map((h) => h.gameId);
    ask({
      title: `Unhold all ${ids.length} games?`, text: 'All held games go back to the queue and play in their turn.', okLabel: 'Unhold all',
      go: () => void run('Unhold all', async () => { for (const id of ids) await api.unhold(id); }, `${ids.length} games are back in the queue`),
    });
  };
  const section = (label: string) => <Txt v="overline" color="inkMuted" style={{ fontSize: 10, marginTop: 4 }}>{label}</Txt>;

  const queue = (
    <Panel style={{ width: wide ? 340 : undefined, flexShrink: 0 }}>
      <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
        {v.role === 'CHIEF' ? <Button label="All rings" icon="menu" variant="secondary" onPress={() => router.push('/chief')} style={{ flexGrow: 1 }} /> : null}
        <Button label="History" icon="list" variant="secondary" onPress={() => router.push('/chief/history')} style={{ flexGrow: 1 }} />
        <Button label="Results" icon="award" variant="secondary" onPress={() => router.push('/chief/rounds')} style={{ flexGrow: 1 }} />
      </View>
      <View style={styles.ph}><Txt v="overline" color="inkMuted">{v.ring ? `Ring ${v.ring}` : 'Ring'} queue</Txt></View>
      {v.queue.previous.length ? <>{section('Previous')}{v.queue.previous.slice(0, 4).map((q) => queueRow(q, 'prev'))}</> : null}
      {v.queue.now ? <>{section('Now')}{queueRow(v.queue.now, 'now')}</> : null}
      {section(ex.next.length ? 'Next' : 'Next · nothing queued')}
      {ex.next.map(nextRow)}
      {ex.plan ? <PlanCardView plan={ex.plan} /> : null}
      {ex.held.length ? (
        <>
          <View style={[styles.ph, { marginTop: 6 }]}>
            {section(`Held games (${ex.held.length})`)}
            {ex.held.filter((h) => !h.pending).length > 1 ? <Button label="Unhold all" variant="secondary" disabled={busy} onPress={unholdAll} style={{ minHeight: 34, paddingHorizontal: 12 }} /> : null}
          </View>
          {ex.held.map(heldRow)}
        </>
      ) : null}
    </Panel>
  );

  const tags = [
    v.waiting === 'OPERATOR_START' ? 'Waiting for start' : v.waiting === 'PAUSED' ? 'Paused' : v.waiting === 'STOPPED' ? 'Stopped' : null,
    v.tie?.state === 'OPEN' ? 'Tie' : null,
    v.formChanged ? 'Form changed' : null,
  ].filter((t): t is string => !!t);

  const act = v.actions;
  const tc = v.timeCheck;
  const clockButtons = gameId ? (
    <>
      {v.stoppedNote ? <Txt v="caption" color="inkMuted" style={{ textAlign: 'center', maxWidth: 340 }}>{v.stoppedNote}</Txt> : null}
      <View style={styles.btnRow}>
      {act.start ? <Button label={act.start.label} icon="play" lines={2} style={styles.clockBtn} disabled={busy} onPress={() => (v.notReady.length
        ? ask({ title: t('wl_start_noready_q', 'A judge is not ready'), text: t('wl_start_noready', 'Not ready: {seats} (not signed in or offline). Start anyway?', { seats: v.notReady.map((n) => `J${n}`).join(', ') }), okLabel: t('wl_start', 'Start game'), go: () => void run('Start', () => api.start(gameId)) })
        : void run('Start', () => api.start(gameId)))} /> : null}
      {act.pause ? <Button label={act.pause.label} icon="pause" variant="secondary" lines={2} style={styles.clockBtn} disabled={busy} onPress={() => run('Pause', () => api.pause(gameId))} /> : null}
      {act.resume ? <Button label={act.resume.label} icon="play" lines={2} style={styles.clockBtn} disabled={busy} onPress={() => run('Resume', () => api.resume(gameId))} /> : null}
      {act.stop ? <Button label={act.stop.label} icon="stop" variant="danger" lines={2} style={styles.clockBtn} disabled={busy} onPress={() => stopGame(gameId)} /> : null}
      {act.timewarn && tc?.pending ? <Button label={act.timewarn.label} icon="alert" variant="danger" lines={2} style={styles.clockBtn} disabled={busy} onPress={() => timeWarning(gameId, tc)} /> : null}
      {act.contgame ? <Button label={act.contgame.label} icon="play" variant="secondary" lines={2} style={styles.clockBtn} disabled={busy} onPress={() => continueClock(gameId)} /> : null}
      </View>
    </>
  ) : null;

  const main = (
    <View style={{ flex: 1, gap: space[3], minWidth: 0 }}>
      {v.mode === 'game' ? <Panel><StepTrack steps={steps(v.stage)} showLabels={wide} /></Panel> : null}
      {v.mode === 'empty' || v.mode === 'loading' ? (
        <Panel>
          <View style={styles.empty}>
            <Icon name="flag" size={32} color={c.inkMuted} />
            <Txt v="heading">{v.mode === 'loading' ? 'Loading the ring…' : 'No game on the mat'}</Txt>
            {v.mode === 'empty' ? <Txt v="body" color="inkMuted">The next game appears here when it is called to the mat.</Txt> : null}
          </View>
        </Panel>
      ) : null}
      {v.mode === 'other' ? (
        <Panel>
          <View style={styles.empty}>
            <Icon name="lock" size={32} color={c.inkMuted} />
            <Txt v="heading">Game {v.gameNo} is scored by another method (read-only)</Txt>
          </View>
        </Panel>
      ) : null}
      {v.mode === 'game' ? <BoutPanel v={v} wide={wide} tags={tags}>{clockButtons}</BoutPanel> : null}
      {v.mode === 'game' ? (
        <>
          <JudgeTiles v={v} onSeat={setSeatNo} />
          <JudgeBoard v={v} />
          <Provisional v={v} />
          <TapsPanel forms={v.reviewForms} />
        </>
      ) : null}
      {v.mode === 'game' ? (
        <>
          <TiePanel v={v} busy={busy} onWinner={() => setSheet('winner')} onRematch={() => setSheet('rematch')} />
          <ActionsPanel v={v} run={run} ask={ask} busy={busy} onWalkover={() => setSheet('walkover')} onMore={() => setSheet('more')} onForms={() => setSheet('forms')} onRematch={() => setSheet('rematch')}
            onGameForms={() => setSheet('gameForms')} onRoundForms={() => setSheet('roundForms')} />
        </>
      ) : null}
      {v.mode === 'game' || v.mode === 'empty' ? (
        <Panel>
          <View style={{ gap: 6 }}>
            <Txt v="overline" color="inkMuted">Venue display</Txt>
            <Segmented value={v.display} options={DISPLAY} onChange={(mode) => run('Display', () => api.setDisplay(mode))} />
            <Button
              label="TV link"
              icon="tv"
              variant="secondary"
              disabled={busy}
              onPress={() => ask({
                title: 'Create a new TV link?',
                text: 'The old link stops working.',
                okLabel: 'Create link',
                go: () => void run('TV link', async () => { setTvLink(await api.displayLink()); }, 'TV link created'),
              })}
            />
          </View>
        </Panel>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.ground }} edges={['top', 'left', 'right', 'bottom']}>
      <MatchBar
        onHome={() => router.push('/ring-status')}
        matchNo={v.gameNo || undefined}
        ring={v.ring ? `Ring ${v.ring}` : undefined}
        category={v.category || roleLabel}
        round={v.round}
        roleLabel={roleLabel}
        connection={v.conn ? 'online' : 'offline'}
        compact={!wide}
      />
      <View style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={[styles.body, { flexDirection: wide ? 'row' : 'column' }]}>
          {wide ? queue : null}
          <View style={{ flex: 1, gap: space[3], minWidth: 0 }}>
            {!v.conn ? <Notice text="Offline. Actions are paused until the connection returns." /> : null}
            <Notice text={error} tone="alert" />
            {v.extras.pending ? (
              <Pressable accessibilityRole="button" onPress={() => router.push('/chief/rounds')}>
                <Notice text={v.extras.pending.text} tone="alert" />
              </Pressable>
            ) : null}
            {v.extras.catAlert ? <Notice text={v.extras.catAlert} /> : null}
            {main}
          </View>
          {!wide ? queue : null}
        </ScrollView>
        {/* "Start done", "Released"…: floats over the page and takes no space, so the buttons do not
            jump when it goes away (a tap aimed at Resume must not land on Stop game). */}
        {notice ? (
          <View pointerEvents="none" style={{ position: 'absolute', top: space[3], left: space[4], right: space[4] }}>
            <Notice text={notice} tone="ok" />
          </View>
        ) : null}
      </View>
      {seatTile ? <SeatSheet v={v} run={run} ask={ask} onClose={() => setSeatNo(null)} seat={seatTile} /> : null}
      {sheet === 'walkover' ? <WalkoverSheet {...sheetCtx} /> : null}
      {sheet === 'winner' || sheet === 'rematch' ? <TieSheet {...sheetCtx} mode={sheet === 'winner' ? 'WINNER' : 'REMATCH'} /> : null}
      {sheet === 'more' ? <MoreSheet {...sheetCtx} /> : null}
      {sheet === 'forms' ? <FormsSheet {...sheetCtx} /> : null}
      {sheet === 'gameForms' ? <FormsSheet {...sheetCtx} mode="game" /> : null}
      {sheet === 'roundForms' ? <FormsSheet {...sheetCtx} mode="round" roundId={v.roundId} /> : null}
      {tvLink ? <TvLinkSheet link={tvLink} onClose={() => setTvLink(null)} /> : null}
      {asking ? (
        <ActionSheet
          title={asking.title}
          text={asking.text}
          reason={asking.reason}
          reasonRequired={asking.reasonRequired}
          initialReason={asking.initialReason}
          okLabel={asking.okLabel}
          noLabel={asking.noLabel}
          danger={asking.danger}
          busy={busy}
          onNo={asking.no ? closeAsk : undefined}
          onClose={closeAsk}
          onConfirm={(reason) => { const a = asking; setAsking(null); a.go(reason); }}
        />
      ) : null}
    </SafeAreaView>
  );
}

function plateOf(a: Athlete) {
  return { entryId: String(a.entryId), name: a.name, nat: a.team ?? '', members: a.members };
}

function BoutPanel({ v, wide, tags, children }: { v: ConsoleView; wide: boolean; tags: string[]; children: React.ReactNode }) {
  const { left, right } = usePkSides();
  const pk = v.kind === 'PK';
  const blue = v.athletes.find((a) => a.corner === 'BLUE') ?? v.athletes[0];
  const red = v.athletes.find((a) => a.corner === 'RED');
  const sideOf = (s: 'chung' | 'hong') => (s === 'chung' ? blue : red);
  const plate = (s: 'chung' | 'hong', mirror: boolean) => {
    const a = sideOf(s);
    if (!a) return <View style={{ flex: 1 }} />;
    return (
      <View style={{ flex: 1, minWidth: 0, width: wide ? undefined : '100%' }}>
        <AthletePlate side={s} athlete={plateOf(a)} tag={s === 'chung' ? 'BLUE' : 'RED'} mirror={mirror} showScores={false} />
      </View>
    );
  };
  return (
    <Panel>
      <View style={[styles.bout, { flexDirection: wide ? 'row' : 'column' }]}>
        {pk ? plate(left, false) : blue ? (
          <View style={{ flex: 1, minWidth: 0, width: wide ? undefined : '100%' }}>
            <AthletePlate side="solo" athlete={plateOf(blue)} tag="ENTRY" mirror={false} showScores={false} />
          </View>
        ) : <View style={{ flex: 1 }} />}
        <View style={{ alignItems: 'center', gap: 6, minWidth: 200, maxWidth: 360 }}>
          <Txt v="scoreHero" color={v.clock.over ? 'alertText' : v.clock.running ? 'goldText' : 'ink'} style={{ fontSize: 52, lineHeight: 52 }} accessibilityRole="timer">{v.clock.text}</Txt>
          {v.clock.label ? <Txt v="overline" color="inkMuted">{v.clock.label}</Txt> : null}
          {v.clock.limit ? <Txt v="caption" color="inkMuted" numberOfLines={1}>{v.clock.limit}</Txt> : null}
          <Txt v="overline">{v.formName ? `${v.formName} · ` : ''}F{v.formNo}/{v.formCount}</Txt>
          {tags.length ? <Txt v="overline" color="goldText">{tags.join(' · ')}</Txt> : null}
          {children}
          {pk ? <SidesButton compact={!wide} /> : null}
        </View>
        {pk ? plate(right, true) : <View style={{ flex: 1 }} />}
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  body: { padding: space[4], gap: space[4] },
  ph: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  q: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderRadius: radius.sm, borderWidth: 1 },
  bout: { alignItems: 'center', gap: space[3] },
  btnRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'center', maxWidth: 360 },
  // A long (translated) label wraps to two lines instead of widening the clock column.
  clockBtn: { flexShrink: 1, maxWidth: '100%' },
  empty: { alignItems: 'center', gap: space[2], paddingVertical: space[5] },
});
