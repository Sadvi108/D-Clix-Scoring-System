// Everything a judge screen shows, from the live ring state, the score sheet and the judge's own
// taps: which screen, whether it is locked and why, the send state, each athlete's provisional
// figures, the deduction keys and the games coming next. Pure, so it is tested without React.
import type { Corner, RingState, ScorePhase, Sheet, SheetKey } from '../api/types';
import { clockView, type ClockView } from './clock';
import type { OutboxEvent } from './outbox';
import { attemptKey, closedFor } from './judgeAthletes';
import { calc, missingItems, type Calc, type Local } from './sheetCalc';
import { fill, type TextFn } from './textFn';

export type Side = 'chung' | 'hong';
export type JudgeMode = 'loading' | 'standby' | 'other' | 'pk' | 'cutoff' | 'freestyle';
/**
 * Same words as the Send button states in `src/ui/scoring.tsx`. `afterStop`: scoring is open but the
 * timer still runs (phase ACCURACY), so Submit waits until the operator stops it (portal Dec 2026).
 */
export type JudgeSendState = 'incomplete' | 'ready' | 'sending' | 'sent' | 'failed' | 'paused' | 'waiting' | 'afterStop';

/** Fits the athlete plate of `src/ui/match.tsx`. */
export interface PlateAthlete { entryId: string; name: string; nat: string; members?: string[] }
/** `closed`: nothing to score for this athlete — out of the form, or already sent by this judge. */
export interface SideView { corner: Corner; athlete: PlateAthlete; local: Local; calc: Calc | null; can: Record<string, boolean>; closed: 'SENT' | 'OUT' | null }
export interface JudgeNotice { icon: 'clock' | 'pause' | 'check' | 'alert'; text: string }

export interface JudgeView {
  mode: JudgeMode;
  gameId: string | null;
  gameNo: string;
  ring: string;
  seat: number | null;
  category: string;
  round: string;
  formNo: number;
  formCount: number;
  formName: string;
  clock: ClockView;
  conn: boolean;
  /** Nothing can be entered (no game, other method, not open, sent, or a send is waiting). */
  locked: boolean;
  /** Which part the server opens now (portal Dec 2026); null on servers without phases. */
  phase: ScorePhase | null;
  /** Section 0 shut: the deduction keys, their undo and Freestyle technical items (also after Stop). */
  accLocked: boolean;
  /** Section 1 shut: the presentation items (also while the timer runs). */
  presLocked: boolean;
  notice: JudgeNotice | null;
  sendState: JudgeSendState;
  sendError: string | null;
  receiptAt: string | null;
  chung: SideView | null;
  hong: SideView | null;
  keys: { major?: SheetKey; minor?: SheetKey };
  missing: number;
  next: { gameNo: string; label: string }[];
}

export interface JudgeViewInput {
  state: RingState | null;
  seat: number | null;
  conn: boolean;
  sheet: Sheet | null;
  local: (corner: Corner) => Local;
  /** A send for the current form is waiting in the outbox. */
  queued: boolean;
  lastEvent: OutboxEvent | null;
  /** Milliseconds since the full state arrived (moves the clock). */
  sinceRecvMs: number;
  /** When `lastEvent` happened (ms since epoch). */
  lastEventAt: number;
  /** When the latest full state arrived (ms since epoch). */
  stateAt: number;
  /** This tablet's send for this game, form and attempt went through earlier (stays until a new one). */
  sentLatch?: boolean;
  /** Server text for a key, else the English fallback. */
  t?: TextFn;
}

export const sideOf = (c: Corner): Side => (c === 'RED' ? 'hong' : 'chung');

function canTap(k: SheetKey, c: Calc | null, hasTech: boolean) {
  if (!c) return true;
  // Until every item is set the part a key takes from may still read 0 (Freestyle technical items,
  // presentation, total), so the key stays open; the calculation never goes below 0.
  if ((hasTech || k.target === 'TOTAL' || k.target === 'PRESENTATION') && !c.ok) return true;
  const room = k.target === 'PRESENTATION' ? c.pres : k.target === 'TOTAL' ? c.tot : c.acc;
  return room >= Math.abs(k.value) - 1e-9;
}

export function buildJudgeView(i: JudgeViewInput): JudgeView {
  const st = i.state;
  const cur = st?.current ?? null;
  const t = i.t ?? fill;
  const sorted = [...(i.sheet?.sections[0]?.keys ?? [])].sort((a, b) => Math.abs(b.value) - Math.abs(a.value));

  const side = (corner: Corner): SideView | null => {
    const a = cur?.athletes.find((x) => x.corner === corner);
    if (!a) return null;
    const local = i.local(corner);
    const closed = cur ? closedFor(cur, corner) : null;
    const cl = i.sheet && !closed ? calc(i.sheet, local) : null;
    return {
      corner,
      athlete: { entryId: String(a.entryId), name: a.name, nat: a.team ?? '', members: a.members },
      local,
      calc: cl,
      can: Object.fromEntries(sorted.map((k) => [k.code, !closed && canTap(k, cl, (i.sheet?.sections[0]?.items?.length ?? 0) > 0)])),
      closed,
    };
  };
  const chung = cur ? side(cur.athletes.some((a) => a.corner === 'BLUE') ? 'BLUE' : 'SOLO') : null;
  const hong = cur ? side('RED') : null;
  const missing = i.sheet ? missingItems(i.sheet, [chung, hong].filter((s): s is SideView => !!s && !s.closed).map((s) => s.local)) : 0;

  // The sheet of the current form decides (a cut-off game can mix Freestyle and Recognized forms);
  // the game's `free` flag only stands in until that sheet has loaded.
  const formNo = cur?.formNo ?? 1;
  const sheetNow = i.sheet && i.sheet.formNo === formNo ? i.sheet : null;
  const isFree = sheetNow ? (sheetNow.sections[0]?.items?.length ?? 0) > 0 : !!cur?.free;
  const mode: JudgeMode = !st ? 'loading' : !cur ? 'standby' : cur.method === 'OTHER' ? 'other'
    : isFree ? 'freestyle' : cur.kind === 'PK' ? 'pk' : 'cutoff';

  const phase = cur?.phase ?? null;
  // The last send result, if it is for this game, form and attempt (a job without an attempt matches).
  const job = i.lastEvent?.job;
  const ev = job && cur && job.gameId === cur.gameId && job.formNo === formNo && (job.attempt == null || job.attempt === attemptKey(cur)) ? i.lastEvent : null;
  // The latch keeps a send counted after the next state arrives, even before the server shows `my.sent`.
  const sent = !!cur?.my?.sent || !!i.sentLatch || (ev?.kind === 'sent' && i.lastEventAt >= i.stateAt);
  // No retry while the timer runs: the server takes no send then. A refusal seen in ACCURACY came
  // from a send the operator overtook (Continue while it was in flight); the retry shows after Stop.
  const failed = !sent && !i.queued && ev?.kind === 'rejected' && phase !== 'ACCURACY';
  const paused = cur?.waiting === 'PAUSED' || cur?.clock?.state === 'PAUSED';
  const stopped = cur?.waiting === 'STOPPED' || cur?.clock?.state === 'STOPPED';
  // Older servers close scoring at Stop; with phases Stop opens presentation instead (portal Dec 2026).
  const stoppedClosed = stopped && !phase;
  const serverLocked = !!cur?.readOnly || !!cur?.my?.locked;
  const open = !!cur?.scoringOpen && !paused && !stoppedClosed && !serverLocked;
  const sendState: JudgeSendState = sent ? 'sent' : i.queued ? 'sending' : failed ? 'failed'
    : !open ? (paused ? 'paused' : 'waiting') : phase === 'ACCURACY' ? 'afterStop'
    : missing > 0 || !i.sheet ? 'incomplete' : 'ready';
  const locked = !cur || mode === 'other' || !open || sent || i.queued;
  const accLocked = locked || phase === 'PRESENTATION';
  const presLocked = locked || phase === 'ACCURACY';
  // No deduction key while section 0 is shut (after Stop, after sending, ...).
  const keysOff = (s: SideView | null): SideView | null =>
    s && accLocked ? { ...s, can: Object.fromEntries(Object.keys(s.can).map((k) => [k, false])) } : s;

  // Same order and words as the portal banner (screens/judge.js `build`); the app adds its own
  // outbox and connection notices, which have no server text.
  let notice: JudgeNotice | null = null;
  if (cur) {
    if (mode === 'other') notice = { icon: 'alert', text: t('wl_other_method', 'Game {n} is scored another way', { n: cur.gameNo }) };
    else if (sent) notice = { icon: 'check', text: t('wl_sent_wait', 'Waiting for the other judges and the operator.') };
    else if (i.queued) notice = { icon: 'clock', text: i.conn ? t('wl_submitting', 'Submitting…') : 'Saved on this tablet · it will be submitted when the connection is back.' };
    else if (!i.conn) notice = { icon: 'alert', text: 'Offline · your taps are kept on this tablet.' };
    else if (serverLocked) notice = { icon: 'pause', text: 'Scoring is locked for this form.' };
    else if (paused) notice = { icon: 'pause', text: t('wl_paused', 'Paused by the operator. Scoring is locked.') };
    else if (stoppedClosed || (!cur.scoringOpen && cur.waiting === 'STOPPED')) notice = { icon: 'pause', text: t('wl_stopped', 'Game stopped by the operator.') };
    else if (!cur.scoringOpen) notice = { icon: 'clock', text: cur.stage === 'ON_MAT' ? t('wl_wait_start', 'Waiting for the operator to start…') : t('wl_not_open', 'Scoring is not open') };
    else if (phase === 'ACCURACY') notice = { icon: 'clock', text: t('wl_phase_acc', 'Timer running: enter accuracy / technical now. Presentation opens when the operator stops the timer.') };
    else if (phase === 'PRESENTATION') notice = { icon: 'check', text: t('wl_phase_pres', 'Timer stopped: accuracy / technical are locked. Enter the presentation score and submit.') };
  }

  const cat = st?.category;
  return {
    mode,
    gameId: cur?.gameId ?? null,
    gameNo: cur ? String(cur.gameNo) : '',
    ring: st?.ring ?? '',
    seat: i.seat,
    category: cat ? [cat.name, cat.ageGroup, cat.gender].filter(Boolean).join(' · ') : st?.tournament?.name ?? '',
    round: st?.round?.name ?? cur?.bout?.roundName ?? '',
    formNo,
    formCount: Math.max(1, cur?.forms.length ?? 1),
    formName: cur?.forms.find((f) => f.formNo === formNo)?.name ?? i.sheet?.formName ?? '',
    clock: clockView(cur?.clock, i.sinceRecvMs, t),
    conn: i.conn,
    locked,
    phase,
    accLocked,
    presLocked,
    notice,
    sendState,
    sendError: failed && ev?.kind === 'rejected' ? ev.message : null,
    receiptAt: ev?.kind === 'sent' ? ev.receipt.receipt.receivedAt : null,
    chung: keysOff(chung),
    hong: keysOff(hong),
    keys: { major: sorted[0], minor: sorted[1] },
    missing,
    next: (st?.next ?? st?.queue ?? []).filter((g) => g.gameId !== cur?.gameId).slice(0, 3).map((g) => ({ gameNo: String(g.gameNo), label: g.label })),
  };
}
