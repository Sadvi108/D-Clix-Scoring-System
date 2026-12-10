// What the operator and chief console shows, from the operator ring state and the game review:
// header, clock, which buttons show (same rules as the web app's controlsHtml), judge tiles,
// the judge board (draft yellow, sent green, dropped struck through), PK suggestion, tie, queue.
import type { Corner, Current, DisplayMode, QueueGame, Review, RingState, Role, SeatState, Athlete, TimeCheck } from '../api/types';
import { clockView, fmtUp, type ClockView } from './clock';
import { buildQueueExtras, seatBaseText, seatReady, seatText, type QueueExtras } from './queueView';
import { fill, type TextFn } from './textFn';

export type ConsoleAction = 'start' | 'pause' | 'resume' | 'stop' | 'declare' | 'release' | 'walkover' | 'noshow' | 'withdraw' | 'more' | 'forms' | 'gameForms' | 'roundForms' | 'hold' | 'timewarn' | 'contgame';
export type ConsoleMode = 'loading' | 'empty' | 'other' | 'game';
export type SeatStatus = NonNullable<SeatState['status']>;

export interface SeatTile { seat: number; status: SeatStatus; online: boolean; unsent: number; device: string | null; totals: string | null; /** Real device state (portal Dec 2026). */ text: string; /** The same without the unsent count. */ base: string; ready: boolean; /** A judge holds the seat, so it can be freed. */ canFree: boolean }
export interface BoardRow {
  seat: number;
  state: 'NONE' | 'DRAFT' | 'SENT';
  accuracy: string | null;
  presentation: string | null;
  total: string | null;
  offTotal: boolean;
  offAcc: boolean;
  offPres: boolean;
  excluded: 'HIGH' | 'LOW' | null;
  /** Which way a dropped accuracy / presentation figure went. */
  accWhy: 'HIGH' | 'LOW' | null;
  presWhy: 'HIGH' | 'LOW' | null;
  seatStatus: SeatStatus;
}
export interface BoardColumn { corner: Corner; name: string; team: string; rows: BoardRow[]; average: string | null; accAverage: string | null; presAverage: string | null }

export interface ConsoleView {
  mode: ConsoleMode;
  role: Role;
  conn: boolean;
  ring: string;
  category: string;
  round: string;
  gameId: string | null;
  gameNo: string;
  kind: 'PK' | 'CUTOFF' | null;
  free: boolean;
  stage: string;
  waiting: string | null;
  formNo: number;
  formCount: number;
  formName: string;
  clock: ClockView;
  athletes: Athlete[];
  actions: Partial<Record<ConsoleAction, { label: string }>>;
  /** `rematchForms`: a PK tie, chief only — the forms a rematch may be ordered on (portal Dec 2026). */
  declare: { suggested: 'BLUE' | 'RED' | 'TIE' | 'NONE' | null; waitForChief: boolean; rematchForms: { formNo: number; name?: string }[] | null } | null;
  seats: SeatTile[];
  /** Seats signed in and online. */
  readyCount: number;
  /** Seats not ready: Start asks first. */
  notReady: number[];
  /** The timer was stopped (text with the time), else null: no Pause / Stop then. */
  stoppedNote: string | null;
  /** The time check after Stop; `pending` until the operator answers the over / under time question. */
  timeCheck: TimeCheck | null;
  /** This cut-off game performs other forms than its round. */
  formChanged: boolean;
  roundId: number | null;
  /** Some figure is struck through: show the legend. */
  dropped: boolean;
  extras: QueueExtras;
  sentCount: number;
  seatCount: number;
  board: BoardColumn[];
  pk: Review['pk'];
  reviewForms: Review['forms'];
  tie: (Review['tie'] & { canDecide: boolean }) | null;
  queue: { previous: QueueGame[]; now: QueueGame | null; next: QueueGame[] };
  display: DisplayMode;
}

export interface ConsoleViewInput { state: RingState | null; review: Review | null; role: Role; conn: boolean; sinceRecvMs: number; /** Server texts; English when left out. */ t?: TextFn }

/** Load the review while a game is on the mat or being scored, after all judges sent, or when stopped (web app rule). */
export function needsReview(cur: Current): boolean {
  return ['SCORING_OPEN', 'ON_MAT', 'JUDGES_SENT', 'WITH_CHIEF'].includes(cur.stage) || cur.clock?.state === 'STOPPED';
}

const sum = (a: string | null, b: string | null) => (a == null && b == null ? null : (parseFloat(a ?? '0') + parseFloat(b ?? '0')).toFixed(1));

export function buildConsoleView(i: ConsoleViewInput): ConsoleView {
  const t = i.t ?? fill;
  const st = i.state;
  const cur = st?.current ?? null;
  const mode: ConsoleMode = !st ? 'loading' : !cur ? 'empty' : cur.method === 'OTHER' ? 'other' : 'game';
  const pk = cur?.kind === 'PK';
  const stopped = cur?.clock?.state === 'STOPPED' || cur?.waiting === 'STOPPED';
  const allSent = !!cur && ['JUDGES_SENT', 'WITH_CHIEF'].includes(cur.stage);
  const started = cur?.stage === 'SCORING_OPEN';
  const app = cur?.method === 'APP';
  const formNo = cur?.formNo ?? 1;
  const formCount = Math.max(1, cur?.forms.length ?? 1);

  const actions: ConsoleView['actions'] = {};
  // After Stop the server checks the time: over / under time waits for the operator's answer
  // (penalty or a reason) before release or declare (portal Dec 2026 buildCtrl).
  const tcPending = !!cur?.timeCheck?.pending;
  const noneSent = !((cur?.submissions?.sent ?? 0) > 0);
  if (cur && mode === 'game') {
    if (cur.stage === 'ON_MAT' && !stopped) {
      const nf = cur.forms.find((f) => f.status !== 'DONE')?.formNo ?? formNo;
      actions.start = { label: cur.forms.length > 1 ? t('wl_start_form', 'Start game (Form {n})', { n: nf }) : t('wl_start', 'Start game') };
    } else if (started && cur.clock?.state === 'PAUSED') {
      actions.resume = { label: t('wl_resume', 'Resume') };
      actions.stop = { label: t('wl_stop_game', 'Stop game') };
    } else if (started && stopped) {
      // Pause and Stop would be refused once the timer is stopped. Continue undoes a Stop pressed by mistake, until a judge sends.
      if (tcPending) actions.timewarn = { label: t('wl_time_answer', 'Time warning: answer') };
      if (noneSent) actions.contgame = { label: t('wl_continue_clock', 'Continue timer') };
    } else if (started && cur.clock?.state === 'DONE') {
      // Every judge has sent: the clock is finished, nothing to stop.
    } else if (started) {
      actions.pause = { label: t('wl_pause', 'Pause') };
      actions.stop = { label: t('wl_stop_game', 'Stop game') };
    }
    // The panel draws one "Declare {name}" button per athlete (wl_declare), so this label is not shown.
    if (pk && allSent && !tcPending) actions.declare = { label: '' };
    if (allSent && tcPending) actions.timewarn = { label: t('wl_time_answer', 'Time warning: answer') };
    if (!pk && allSent && !tcPending && cur.tie !== 'OPEN') actions.release = { label: t('wl_release_result', 'Release result') };
    if (pk && cur.stage !== 'RELEASED') actions.walkover = { label: t('wl_walkover', 'Walkover') };
    // Cut-off (portal Dec 2026): no-show only before the athlete performed any form; withdraw also
    // between forms, and after the start until a referee sends a score for the open form.
    if (!pk) {
      const begun = cur.forms.some((f) => f.status === 'DONE');
      if (cur.stage === 'ON_MAT' && !begun) actions.noshow = { label: t('wl_noshow_btn', 'No-show') };
      if (cur.stage === 'ON_MAT' || (started && !(cur.submissions?.sent ?? 0))) actions.withdraw = { label: t('wl_withdraw_btn', 'Withdraw') };
    }
    const onMatFree = !pk && app && cur.stage === 'ON_MAT' && !stopped;
    if (onMatFree && st?.settings?.formOverride) actions.gameForms = { label: t('wl_gf_btn', 'Change form (this game)') };
    if (onMatFree && i.role === 'CHIEF' && st?.round?.id) actions.roundForms = { label: t('wl_rf_btn', 'Change round forms') };
    if (onMatFree) actions.hold = { label: t('wl_hold_btn', 'Hold') };
    if (app) actions.more = { label: t('wl_more', 'Penalties & Warnings') };
    if (pk && app && cur.stage !== 'RELEASED') actions.forms = { label: t('wl_sf_btn', 'Set forms') };
  }

  const suggested = i.review?.pk?.suggested ?? null;
  const pkTieChief = suggested === 'TIE' && i.role === 'CHIEF';
  const rematchForms = pkTieChief ? (i.review?.tie?.forms ?? cur?.forms ?? []).map((f) => ({ formNo: f.formNo, name: f.name })) : null;
  const declare = actions.declare ? { suggested, waitForChief: suggested === 'TIE' && i.role !== 'CHIEF', rematchForms } : null;

  const seatsRaw = st?.seats ?? [];
  const seats: SeatTile[] = seatsRaw.map((s) => {
    const sent = (s.scores ?? []).map((x) => x.total ?? sum(x.accuracy, x.presentation)).filter((x): x is string => x != null);
    const draft = (s.draft ?? []).map((x) => sum(x.accuracy, x.presentation)).filter((x): x is string => x != null);
    const status: SeatStatus = s.status ?? (s.online ? 'WAITING' : 'OFFLINE');
    const totals = status === 'SENT' ? sent.join(' · ') || null : status === 'DRAFT' ? draft.join(' · ') || null : null;
    return { seat: s.seat, status, online: s.online, unsent: s.unsent ?? 0, device: s.device ?? null, totals, text: seatText(s, cur?.stage ?? '', t), base: seatBaseText(s, cur?.stage ?? '', t), ready: seatReady(s), canFree: s.hasJudge !== undefined ? !!s.hasJudge : status !== 'EMPTY' };
  });

  const athletes = cur ? [...cur.athletes].sort((a, b) => (a.corner === 'RED' ? 1 : 0) - (b.corner === 'RED' ? 1 : 0)) : [];
  const rForm = i.review?.forms.find((f) => f.formNo === formNo) ?? null;
  const board: BoardColumn[] = athletes.map((a, idx) => {
    const ra = rForm ? rForm.athletes.find((x) => x.name === a.name) ?? rForm.athletes[idx] ?? null : null;
    const rows: BoardRow[] = seatsRaw.map((s) => {
      const sent = (s.scores ?? []).find((x) => x.corner === a.corner);
      const dr = (s.draft ?? []).find((x) => x.corner === a.corner);
      const rj = ra?.judges.find((j) => j.seat === s.seat) ?? null;
      const state: BoardRow['state'] = sent ? 'SENT' : dr && (dr.accuracy != null || dr.presentation != null) ? 'DRAFT' : 'NONE';
      const e = sent ?? (state === 'DRAFT' ? dr! : null);
      const isSent = state === 'SENT';
      return {
        seat: s.seat,
        state,
        accuracy: e?.accuracy ?? null,
        presentation: e?.presentation ?? null,
        total: e ? (isSent ? sent!.total ?? sum(e.accuracy, e.presentation) : sum(e.accuracy, e.presentation)) : null,
        offTotal: isSent && rj?.counted === false,
        offAcc: isSent && rj?.accCounted === false,
        offPres: isSent && rj?.presCounted === false,
        excluded: isSent ? rj?.excluded ?? null : null,
        accWhy: isSent && rj?.counted && rj.accCounted === false ? rj.accExcluded ?? null : null,
        presWhy: isSent && rj?.counted && rj.presCounted === false ? rj.presExcluded ?? null : null,
        seatStatus: s.status ?? (s.online ? 'WAITING' : 'OFFLINE'),
      };
    });
    const avg = (x: string | number | null | undefined) => (x == null ? null : typeof x === 'number' ? x.toFixed(2) : x);
    return { corner: a.corner, name: a.name, team: a.team ?? '', rows, average: ra?.provisional ?? null, accAverage: avg(ra?.accAverage), presAverage: avg(ra?.presAverage) };
  });

  const tieState = i.review?.tie ?? null;
  const cat = st?.category;
  return {
    mode,
    role: i.role,
    conn: i.conn,
    ring: st?.ring ?? '',
    category: cat ? [cat.name, cat.ageGroup, cat.gender].filter(Boolean).join(' · ') : st?.tournament?.name ?? '',
    round: st?.round?.name ?? cur?.bout?.roundName ?? '',
    gameId: cur?.gameId ?? null,
    gameNo: cur ? String(cur.gameNo) : '',
    kind: cur?.kind ?? null,
    free: !!cur?.free,
    stage: cur?.stage ?? '',
    waiting: cur?.waiting ?? null,
    formNo,
    formCount,
    formName: cur?.forms.find((f) => f.formNo === formNo)?.name ?? '',
    clock: clockView(cur?.clock, i.sinceRecvMs, t),
    athletes,
    actions,
    declare,
    seats,
    readyCount: seats.filter((s) => s.ready).length,
    notReady: seats.filter((s) => !s.ready).map((s) => s.seat),
    stoppedNote: cur && started && stopped ? t('wl_stopped_note', 'Timer stopped at {t}. Judges now give the presentation score.', { t: fmtUp(cur.clock?.elapsedMs ?? 0) }) : null,
    timeCheck: cur?.timeCheck ?? null,
    formChanged: !!cur?.formChanged,
    roundId: st?.round?.id ?? null,
    dropped: board.some((b) => b.rows.some((r) => r.offTotal || r.offAcc || r.offPres)),
    extras: buildQueueExtras(st, i.role, { canHold: true, t }),
    sentCount: cur?.submissions?.sent ?? seats.filter((s) => s.status === 'SENT').length,
    seatCount: cur?.submissions?.total ?? seats.length,
    board,
    pk: i.review?.pk ?? null,
    reviewForms: i.review?.forms ?? [],
    tie: tieState && tieState.state !== 'NONE' ? { ...tieState, canDecide: i.role === 'CHIEF' && tieState.state === 'OPEN' } : null,
    queue: { previous: [...(st?.previous ?? [])].reverse(), now: cur ? (st?.queue ?? []).find((g) => g.gameId === cur.gameId) ?? { gameId: cur.gameId, gameNo: cur.gameNo, label: cur.athletes.map((a) => a.name).join(' vs '), stage: cur.stage } : null, next: st?.next ?? (st?.queue ?? []).filter((g) => g.gameId !== cur?.gameId) },
    display: st?.display?.mode ?? 'AUTO',
  };
}
