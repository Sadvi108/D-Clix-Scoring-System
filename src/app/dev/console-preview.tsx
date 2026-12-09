// Dev only: the operator and chief console drawn from fixtures, to check layouts without a PIN or
// server. Pick the game, stage and role with the small bar at the bottom left; actions only show a notice.
import { Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import type { Current, Review, Role } from '@/api/types';
import { ConsoleBody } from '@/features/console/Console';
import { cutoffOpCurrent, cutoffReview, opState, pkOpCurrent, pkReview, tieReview } from '@/live/__fixtures__/console';
import { buildConsoleView } from '@/live/consoleView';
import { ThemeProvider } from '@/theme/ThemeContext';
import { Txt } from '@/ui/primitives';

type Game = 'cutoff' | 'pk' | 'tie' | 'none';
type Stage = 'mat' | 'scoring' | 'paused' | 'sent' | 'stopped' | 'stoppedOver' | 'stoppedOk';

const STAGE_PATCH: Record<Stage, Partial<Current>> = {
  mat: { stage: 'ON_MAT', scoringOpen: false, waiting: 'OPERATOR_START', clock: { ...cutoffOpCurrent.clock!, state: 'READY', running: false, elapsedMs: 0, remainingMs: 90000 } },
  scoring: {},
  paused: { waiting: 'PAUSED', clock: { ...cutoffOpCurrent.clock!, state: 'PAUSED', running: false } },
  sent: { stage: 'JUDGES_SENT', scoringOpen: false, submissions: { sent: 3, total: 3 } },
  stopped: { waiting: 'STOPPED', scoringOpen: false, clock: { ...cutoffOpCurrent.clock!, state: 'STOPPED', running: false } },
  // After Stop (portal Dec 2026): over time waiting for the operator's answer, no judge sent yet (Continue shows).
  stoppedOver: {
    waiting: 'STOPPED', submissions: { sent: 0, total: 3 }, clock: { ...cutoffOpCurrent.clock!, state: 'STOPPED', running: false, elapsedMs: 98400, overAfterSec: 95, allowanceSec: 5 },
    timeCheck: { result: 'OVER', elapsedSec: 98, overAfterSec: 95, underBelowSec: 60, plannedSec: 90, allowanceSec: 5, decision: null, pending: true, penalty: { code: 'OVER_TIME', label: 'Over time', value: '-0.3' } },
  },
  stoppedOk: {
    waiting: 'STOPPED', submissions: { sent: 1, total: 3 }, clock: { ...cutoffOpCurrent.clock!, state: 'STOPPED', running: false, elapsedMs: 88000, overAfterSec: 95, allowanceSec: 5 },
    timeCheck: { result: 'OK', elapsedSec: 88, overAfterSec: 95, underBelowSec: 60, plannedSec: 90, allowanceSec: 5, decision: null, pending: false, penalty: null },
  },
};
const STAGE_LABEL: Partial<Record<Stage, string>> = { stoppedOver: 'stopped · over time pending', stoppedOk: 'stopped · OK' };

export default function ConsolePreview() {
  const [game, setGame] = useState<Game>('cutoff');
  const [stage, setStage] = useState<Stage>('scoring');
  const [role, setRole] = useState<Role>('OPERATOR');
  const [notice, setNotice] = useState<string | null>(null);
  if (!__DEV__) return <Redirect href="/" />;

  const base = game === 'pk' ? pkOpCurrent : game === 'none' ? null : cutoffOpCurrent;
  const W = { name: 'RECOGNIZED INDIVIDUAL WANITA', ageGroup: 'Cadet', gender: 'Female' };
  const L = { name: 'RECOGNIZED INDIVIDUAL LELAKI', ageGroup: 'Cadet', gender: 'Male' };
  // Sample portal Dec 2026 data: categories, held games, rounds waiting for the chief, offline seat age.
  const raw = opState(base, base ? STAGE_PATCH[stage] : {});
  const state = {
    ...raw,
    settings: { formOverride: true }, round: { id: 77, name: 'FINAL' },
    seats: raw.seats?.map((s) => (s.status === 'OFFLINE' ? { ...s, ageSec: 45 } : s)),
    next: [
      { gameId: 'g-2', gameNo: 2, label: 'SAMPLE NEXT', kind: 'CUTOFF' as const, cat: W, roundName: 'FINAL' },
      { gameId: 'g-3', gameNo: 3, label: 'SAMPLE OTHER CATEGORY', kind: 'CUTOFF' as const, cat: L, roundName: 'FINAL' },
    ],
    held: [
      { gameId: 'g-8', gameNo: 8, label: 'SAMPLE HELD', cat: { ...W, round: 'FINAL' }, reason: 'Injured, back in 10 min' },
      { gameId: 'g-9', gameNo: 9, label: 'SAMPLE HELD TWO', cat: W, reason: 'In a Kyorugi bout' },
      { gameId: 'g-7', gameNo: 7, label: 'SAMPLE UNHELD', cat: W, pending: true },
    ],
    pending: { count: 1, rounds: [{ name: 'Cadet Male · Round 2' }] },
  };
  const baseReview: Review | null = game === 'pk' ? pkReview : game === 'tie' ? tieReview : game === 'cutoff' ? cutoffReview : null;
  // Sample deduction taps on the first referee of each athlete (the fixtures have none).
  const review: Review | null = baseReview && {
    ...baseReview,
    forms: baseReview.forms.map((f) => ({ ...f, athletes: f.athletes.map((a) => ({ ...a, judges: a.judges.map((j, k) => (k === 0 ? {
      ...j, taps: { rows: [{ label: 'Major', value: 0.3, counted: 1, taps: 2, undos: 1 }, { label: 'Minor', value: 0.1, counted: 2, taps: 2, undos: 0 }], totalCounted: 3, totalTaps: 4, totalUndos: 1 },
    } : j)) })) })),
  };
  const v = buildConsoleView({ state, review, role, conn: true, sinceRecvMs: 0 });
  const run = async (label: string) => { setNotice(`Preview only: ${label} not sent`); };

  const chip = (label: string, on: boolean, onPress: () => void) => (
    <Pressable key={label} onPress={onPress} style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, backgroundColor: on ? '#f4c247' : '#17223d' }}>
      <Txt style={{ fontSize: 11, color: on ? '#1b1405' : '#eef2fb' }}>{label}</Txt>
    </Pressable>
  );
  return (
    <ThemeProvider name="daylight">
      <StatusBar style="dark" />
      <View style={{ flex: 1 }}>
        <ConsoleBody v={v} run={run} busy={false} error={null} notice={notice} />
        <View style={{ position: 'absolute', left: 8, bottom: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 4, maxWidth: 360, padding: 6, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.6)' }}>
          {(['cutoff', 'pk', 'tie', 'none'] as Game[]).map((g) => chip(g, game === g, () => setGame(g)))}
          {(['mat', 'scoring', 'paused', 'sent', 'stopped', 'stoppedOver', 'stoppedOk'] as Stage[]).map((s) => chip(STAGE_LABEL[s] ?? s, stage === s, () => setStage(s)))}
          {(['OPERATOR', 'CHIEF'] as Role[]).map((r) => chip(r.toLowerCase(), role === r, () => setRole(r)))}
        </View>
      </View>
    </ThemeProvider>
  );
}
