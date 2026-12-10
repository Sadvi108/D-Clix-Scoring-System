// Dev only: the judge screens drawn from fixtures, to check layouts without a PIN or server.
// Switch the game kind, the state and the scoring part with the small bar at the bottom left, or
// open it with them: exp://…/--/dev/judge-preview?kind=freestyle&phase=open&part=pres (add &bar=0 to hide the bar, &long=1 for long UAT names)
import { Redirect, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import type { Corner } from '@/api/types';
import { makeModel } from '@/features/judge/model';
import { ScoringCutoff } from '@/features/judge/ScoringCutoff';
import { ScoringFreestyle } from '@/features/judge/ScoringFreestyle';
import { ScoringPK } from '@/features/judge/ScoringPK';
import { Standby } from '@/features/judge/Standby';
import { useFreeOrientation } from '@/hooks/useFreeOrientation';
import { cutoffCurrent, freestyleCurrent, freestyleSheet, pkCurrent, recognizedSheet, ringState } from '@/live/__fixtures__/judge';
import { createJudgeLocal, type LocalCtx } from '@/live/judgeLocal';
import { buildJudgeView } from '@/live/judgeView';
import { texts, useTexts } from '@/live';
import { useStore } from '@/live/useStore';
import { confirm } from '@/ui/confirm';
import { Txt } from '@/ui/primitives';

type Kind = 'pk' | 'cutoff' | 'freestyle' | 'none';
type Phase = 'open' | 'waiting' | 'paused' | 'sent' | 'offline';
/** The part the server opens (portal Dec 2026): none = an older server without phases. */
type Part = 'none' | 'acc' | 'pres';
const KINDS: Kind[] = ['pk', 'cutoff', 'freestyle', 'none'];
const PHASES: Phase[] = ['open', 'waiting', 'paused', 'sent', 'offline'];
const PARTS: Part[] = ['none', 'acc', 'pres'];
const pick = <T extends string>(list: T[], v: unknown, d: T): T => (list.includes(v as T) ? (v as T) : d);

export default function JudgePreview() {
  const q = useLocalSearchParams<{ kind?: string; phase?: string; part?: string; bar?: string; long?: string }>();
  const [kind, setKind] = useState<Kind>(() => pick(KINDS, q.kind, 'pk'));
  const [phase, setPhase] = useState<Phase>(() => pick(PHASES, q.phase, 'open'));
  const [part, setPart] = useState<Part>(() => pick(PARTS, q.part, 'none'));
  const [confirming, setConfirming] = useState(false);
  useTexts();
  // A new deep link to this screen sets the bar again.
  const link = `${q.kind}|${q.phase}|${q.part}`;
  const [seenLink, setSeenLink] = useState(link);
  if (seenLink !== link) {
    setSeenLink(link);
    setKind(pick(KINDS, q.kind, 'pk'));
    setPhase(pick(PHASES, q.phase, 'open'));
    setPart(pick(PARTS, q.part, 'none'));
    setConfirming(false);
  }
  const local = useMemo(() => createJudgeLocal({ save: async () => {}, canSave: () => false, setTimer: (f, ms) => setTimeout(f, ms), clearTimer: (h) => clearTimeout(h as ReturnType<typeof setTimeout>) }), []);
  useStore(local.store);
  // Same rule as the real judge screen: PK is always landscape, the rest follow the device setting.
  useFreeOrientation(kind === 'pk' ? 'landscape' : null);
  if (!__DEV__) return <Redirect href="/" />;

  const base = kind === 'pk' ? pkCurrent : kind === 'cutoff' ? cutoffCurrent : kind === 'freestyle' ? freestyleCurrent : null;
  const patch = phase === 'waiting' ? { scoringOpen: false, stage: 'ON_MAT', waiting: 'OPERATOR_START' as const }
    : phase === 'paused' ? { scoringOpen: false, waiting: 'PAUSED' as const }
      : phase === 'sent' ? { my: { sent: true } } : {};
  // Form time 1:30 + 10 s allowance. After Stop (presentation) the clock stands still (here over time, red) and scoring stays open.
  const limits = { plannedSec: 90, allowanceSec: 10, overAfterSec: 100 };
  // Otherwise the fixture clock (running), paused with the operator, or not started yet.
  const clock = part === 'pres'
    ? { ...base?.clock, state: 'STOPPED', running: false, remainingMs: null, elapsedMs: 104000, ...limits }
    : phase === 'paused' ? { ...base?.clock, state: 'PAUSED', running: false, remainingMs: null, elapsedMs: base?.clock?.elapsedMs ?? 30000, ...limits }
      : phase === 'waiting' ? { ...base?.clock, state: 'READY', running: false, remainingMs: null, elapsedMs: 0, ...limits }
        : { ...base?.clock, state: base?.clock?.state ?? 'READY', running: !!base?.clock?.running, remainingMs: null, elapsedMs: base?.clock?.elapsedMs ?? 0, ...limits };
  const state = ringState(base, { clock, phase: part === 'acc' ? 'ACCURACY' : part === 'pres' ? 'PRESENTATION' : null, ...patch });
  // long=1: a real long category and athlete name from the UAT (the text must wrap, never be cut).
  if (q.long === '1' && state.current) {
    state.category = { name: 'RECOGNIZED INDIVIDUAL WANITA', ageGroup: 'Cadet (13 tahun – 14 tahun)', gender: 'Female' };
    state.round = { name: 'SEMI-FINAL' };
    state.current = { ...state.current, athletes: state.current.athletes.map((a, n) => ({ ...a, name: n ? 'STEPHANIE QUEK SHU HUI' : 'FELICIA KHOEK HUAI XIANG', team: n ? 'MSN PERAK' : 'PULAU PINANG' })) };
  }
  const sheet = kind === 'freestyle' ? freestyleSheet : recognizedSheet;
  const cur = state.current;
  const ctx: LocalCtx | null = cur ? { ring: 'A', gameId: cur.gameId, formNo: cur.formNo ?? 1, corners: cur.athletes.map((a) => a.corner) } : null;
  const view = buildJudgeView({
    state, seat: 2, conn: phase !== 'offline', sheet,
    local: (c: Corner) => (ctx ? local.get(ctx, c) : { ded: {}, items: {} }),
    queued: false, lastEvent: null, lastEventAt: 0, stateAt: 0, sinceRecvMs: 0, t: texts.t,
  });
  const j = makeModel({ view, sheet, local, ctx, confirming, setConfirming, onSend: () => setPhase('sent'), ask: confirm });

  const screen = view.mode === 'pk' ? <ScoringPK j={j} /> : view.mode === 'freestyle' ? <ScoringFreestyle j={j} /> : view.mode === 'cutoff' ? <ScoringCutoff j={j} /> : <Standby j={j} />;
  const chip = (label: string, on: boolean, onPress: () => void, group = '') => (
    <Pressable key={group + label} onPress={onPress} style={{ paddingHorizontal: 8, paddingVertical: 4, borderRadius: 10, backgroundColor: on ? '#f4c247' : '#17223d' }}>
      <Txt style={{ fontSize: 11, color: on ? '#1b1405' : '#eef2fb' }}>{label}</Txt>
    </Pressable>
  );
  return (
    <View style={{ flex: 1 }}>
      {screen}
      {/* bar=0 in the link hides this bar, to see the bottom of the screen. */}
      {q.bar === '0' ? null : <View style={{ position: 'absolute', left: 8, bottom: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 4, maxWidth: 360, padding: 6, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.6)' }}>
        {KINDS.map((k) => chip(k, kind === k, () => { setKind(k); local.clear(); }))}
        {PHASES.map((p) => chip(p, phase === p, () => setPhase(p)))}
        {PARTS.map((p) => chip(p, part === p, () => setPart(p), 'part:'))}
      </View>}
    </View>
  );
}
