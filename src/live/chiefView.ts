// What the chief screens show, from /rings/overview, /history, /rounds and /rounds/{id}/results.
// Same rules as the web app (live.php allRingsHtml, historyHtml, resultsHtml). Pure, tested without React.
import type { AuditItem, GameOutcome, HistoryAthlete, HistoryGame, RingsOverview, Role, RoundResults, RoundsList } from '../api/types';
import { catOf, kindName } from './queueView';
import { cornerName, fill, type TextFn } from './textFn';

export type Tone = 'ok' | 'warn' | 'bad' | 'idle';
export interface Tag { label: string; tone: Tone }

const STAGE: Record<string, string> = {
  QUEUED: 'Queued', ON_MAT: 'On mat', SCORING_OPEN: 'Scoring', JUDGES_SENT: 'Judges sent', WITH_CHIEF: 'With RIC', RELEASED: 'Released',
};
const stageText = (t: TextFn, st: string) => t(`stage_${st}`, STAGE[st] ?? String(st));
const kind = (k: string | undefined, t: TextFn) => kindName(k === 'PK' ? 'PK' : 'CUTOFF', t);
const join = (xs: (string | null | undefined | false)[], sep = ' · ') => xs.filter((x): x is string => !!x).join(sep);

export interface RingCard {
  ring: string;
  tone: Tone;
  state: string;
  game: string | null;
  detail: string;
  pct: number;
  done: number;
  left: number;
  operator: 'online' | 'offline' | 'none';
  judgesOnline: number;
  judgesSignedIn: number;
  tie: boolean;
  /** The ring this chief has open. */
  mine: boolean;
}

export function overviewCards(o: RingsOverview, myRing: string | null, t: TextFn = fill): RingCard[] {
  return o.rings.map((r) => {
    const c = r.current;
    const [tone, state]: [Tone, string] = !c ? ['idle', t('wl_idle', 'Idle')]
      : c.clock?.state === 'STOPPED' ? ['bad', t('wl_d_stopped', 'Stopped')]
        : c.clock?.state === 'PAUSED' ? ['warn', t('wl_clk_PAUSED', 'Paused')]
          : c.stage === 'SCORING_OPEN' ? ['ok', stageText(t, 'SCORING_OPEN')]
            : c.stage === 'ON_MAT' ? ['warn', stageText(t, 'ON_MAT')]
              : ['idle', stageText(t, c.stage)];
    return {
      ring: r.ring,
      tone,
      state,
      game: c ? `${c.gameNo} · ${c.label}` : null,
      detail: c ? join([kind(c.kind, t), c.roundName, c.formNo ? t('wl_form_n', 'Form {n}', { n: c.formNo }) : null, t('wl_sent_n', 'sent {s}/{t}', { s: c.seats.sent, t: c.seats.total ?? '?' })]) : t('wl_no_game_mat', 'No game on the mat'),
      pct: r.gamesTotal ? Math.round((100 * r.gamesDone) / r.gamesTotal) : 0,
      done: r.gamesDone,
      left: r.gamesLeft,
      operator: r.operatorOnline ? 'online' : r.operatorSignedIn ? 'offline' : 'none',
      judgesOnline: r.judgesOnline,
      judgesSignedIn: r.judgesSignedIn,
      tie: !!c?.tie && c.tie !== 'NONE',
      mine: !!myRing && myRing.toUpperCase() === r.ring.toUpperCase(),
    };
  });
}

const OUTCOME: Record<string, Tag> = {
  RELEASED: { label: 'Released', tone: 'ok' },
  WITHDRAWN: { label: 'Withdrawn', tone: 'bad' },
  NO_SHOW: { label: 'No-show', tone: 'bad' },
  DISQUALIFIED: { label: 'Disqualified', tone: 'bad' },
};
export const outcomeTag = (o: GameOutcome, t: TextFn = fill): Tag => {
  const x = OUTCOME[o];
  return x ? { label: t(`stage_${o}`, x.label), tone: x.tone } : { label: o, tone: 'idle' };
};

export function winnerName(g: HistoryGame, t: TextFn = fill): string | null {
  if (!g.winner) return null;
  // The server has sent both athletes of a feeder game in one corner (UAT 28 Nov); the one ranked 1 won.
  const inCorner = (g.athletes ?? []).filter((a) => a.corner === g.winner);
  const won = inCorner.find((a) => a.result?.rank === 1) ?? inCorner[0];
  return won?.name ?? cornerName(t, g.winner);
}

export interface HistoryRow { gameId: string; ring?: string; no: string; title: string; sub: string; winner: string | null; tag: Tag; color: string | null; reason: string | null }
/** The tag of a finished game: a game that was stopped and then released says so, in a warning tone. */
export const gameTag = (g: HistoryGame, t: TextFn = fill): Tag =>
  g.stopped && g.outcome === 'RELEASED' ? { label: t('wl_hist_stopped_tag', 'Released (game was stopped)'), tone: 'warn' } : outcomeTag(g.outcome, t);

/** "stopped", with the reason the operator gave after it. */
export const stoppedWord = (g: HistoryGame, t: TextFn = fill) => t('wl_stopped_lc', 'stopped') + (g.stopReason ? `: ${g.stopReason}` : '');

/** The reason line of the game detail: the withdraw / no-show reason, or what is known about the stop. */
export function gameReason(g: HistoryGame, t: TextFn = fill): string | null {
  if (g.reason) return t('wl_hist_reason', 'Reason: {r}', { r: g.reason });
  if (!g.stopped) return null;
  const base = g.stopReason ? t('wl_hist_stopped', 'Game was stopped: {r}.', { r: g.stopReason }) : t('wl_hist_stopped_nr', 'Game was stopped.');
  return g.stopNoScore ? `${base} ${t('wl_hist_stopped_ns', 'The stopped athlete has no score or rank.')}` : base;
}

/** An athlete's figure in the game detail; in a stopped game an athlete without a result has no score. */
export function athleteFigure(g: HistoryGame, a: HistoryAthlete, t: TextFn = fill): { total: string; rank: string | null } {
  if (a.result) return { total: a.result.total ?? '—', rank: a.result.rank != null ? `${t('res_rank', 'Rank')} ${a.result.rank}` : null };
  return { total: '—', rank: g.stopped ? t('wl_hist_noscore', 'No score (game stopped)') : null };
}

export function historyRow(g: HistoryGame, t: TextFn = fill): HistoryRow {
  const cat = catOf(g.cat);
  return {
    gameId: g.gameId,
    ring: g.ring,
    no: String(g.gameNo),
    title: g.label,
    sub: join([cat?.text, kind(g.kind, t), g.roundName, g.stopped ? stoppedWord(g, t) : null]),
    winner: winnerName(g, t),
    tag: gameTag(g, t),
    color: cat?.color ?? null,
    reason: g.reason ? t('wl_hist_reason', 'Reason: {r}', { r: g.reason }) : null,
  };
}

export const catLineOf = (g: HistoryGame) => catOf(g.cat)?.text ?? null;

/** Chief: a cut-off withdraw / no-show recorded by mistake can be undone (portal Dec 2026). */
export const canUndoOutcome = (g: HistoryGame, role: Role) => role === 'CHIEF' && g.kind !== 'PK' && (g.outcome === 'WITHDRAWN' || g.outcome === 'NO_SHOW');

export interface AuditLine { at: string; text: string }
export function auditLines(items: AuditItem[]): AuditLine[] {
  return items.map((a) => ({
    at: a.at,
    text: join([join([a.action.replace(/_/g, ' ').toLowerCase(), a.seat ? `J${a.seat}` : null, a.winner ?? null], ' '), a.reason]),
  }));
}

export interface PkGroup { title: string; games: { gameId: string; ring?: string; title: string; sub: string }[] }
export type RoundState = 'AWAITING' | 'ONGOING' | 'UPCOMING' | 'COMPLETED';
export interface RoundLine { roundId: number; title: string; sub: string; pct: number; decided: boolean; state: RoundState; stateTag: Tag; medals: string | null }
export interface RoundGroup { state: RoundState; title: string; rounds: RoundLine[] }
export interface RoundsView { pk: PkGroup[]; rounds: RoundLine[]; groups: RoundGroup[]; empty: boolean }
const ROUND_STATE: Record<RoundState, Tag> = {
  AWAITING: { label: 'Confirm now', tone: 'bad' },
  ONGOING: { label: 'Ongoing', tone: 'warn' },
  UPCOMING: { label: 'Upcoming', tone: 'idle' },
  COMPLETED: { label: 'Completed', tone: 'ok' },
};
const roundTag = (st: RoundState, t: TextFn): Tag => ({ label: t(`wl_res_st_${st}`, ROUND_STATE[st].label), tone: ROUND_STATE[st].tone });
const ORDER: RoundState[] = ['AWAITING', 'ONGOING', 'UPCOMING', 'COMPLETED'];
const SECTION: Record<RoundState, string> = { AWAITING: 'Waiting for the RIC to confirm', ONGOING: 'Ongoing', UPCOMING: 'Upcoming', COMPLETED: 'Completed' };
export const medalName = (m: string, t: TextFn = fill) => (['Gold', 'Silver', 'Bronze'].includes(m) ? t(`wl_medal_${m}`, m) : m);

export function roundsView(d: RoundsList, t: TextFn = fill): RoundsView {
  const pk = (d.pk ?? []).map((c) => ({
    title: join([c.eventType, c.ageGroup, c.gender, c.category]) + (c.toPlay ? ` · ${t('wl_res_pk_left', '{n} games to play', { n: c.toPlay })}` : ''),
    games: c.games.map((g) => ({
      gameId: g.gameId,
      ring: g.ring,
      title: join([g.roundName ?? null, `${t('game', 'Game')} ${g.gameNo}`]),
      sub: g.winner ? t('wl_winner_is', 'Winner: {name}', { name: `${g.winner}${g.loser ? ` · ${g.loser}` : ''}` }) : g.label,
    })),
  }));
  const rounds = d.rounds.map((r): RoundLine => {
    const state = (ORDER.includes(r.state as RoundState) ? r.state : 'ONGOING') as RoundState;
    return {
    roundId: r.roundId,
    state,
    stateTag: roundTag(state, t),
    medals: r.medals?.length ? r.medals.map((m) => `${medalName(m.medal, t)}: ${m.name}`).join('  ·  ') : null,
    title: `${r.category} · ${t('wl_res_round', '{code}', { code: r.code })}`,
    sub: join([r.eventType, r.ageGroup, r.gender, t('wl_res_scored', '{s}/{a} scored', { s: r.scored, a: r.athletes }), r.qualifyCount ? (r.byFlight ? t('wl_res_cut_flight', '{n} qualify: the best of each flight', { n: r.qualifyCount }) : t('wl_res_cut', 'Top {n} qualify (cut line)', { n: r.qualifyCount })) : null]),
    pct: r.athletes ? Math.round((100 * r.scored) / r.athletes) : 0,
    decided: r.decided,
    };
  });
  const groups = ORDER.map((st) => ({ state: st, title: t(`wl_res_sec_${st}`, SECTION[st]), rounds: rounds.filter((r) => r.state === st) })).filter((g) => g.rounds.length);
  return { pk, rounds, groups, empty: !pk.length && !rounds.length };
}

const ROW_STATUS: Record<string, string> = { DISQUALIFIED: 'Disqualified', WITHDRAWN: 'Withdrawn', NO_SHOW: 'No-show', STOPPED: 'Stopped (not finished)' };
export interface ResultLine { entryId: number; rank: string; name: string; team: string; total: string; part: string; presentation: string; tie: boolean; bold: boolean; tag: Tag | null; rematch: string | null; canSettle: boolean }
export interface ResultsView {
  title: string;
  sub: string;
  cut: string;
  partLabel: string;
  presLabel: string;
  rankLabel: string;
  athleteLabel: string;
  totalLabel: string;
  rows: ResultLine[];
  showConfirm: boolean;
  canConfirm: boolean;
  /** Chief: change the forms of the round while it is not confirmed. */
  canForms: boolean;
  footer: { tone: Tone; text: string } | null;
}

const dash = (s: string | null | undefined) => (s == null ? '—' : s);

export function resultsView(rr: RoundResults, role: Role, t: TextFn = fill): ResultsView {
  const rows = rr.rows.map((r): ResultLine => {
    const tag: Tag | null = r.status !== 'OK' ? { label: t(`stage_${r.status}`, ROW_STATUS[r.status] ?? r.status), tone: r.status === 'STOPPED' ? 'warn' : 'bad' }
      : r.medal ? { label: medalName(r.medal, t), tone: 'ok' }
      : r.qualified === true ? { label: t('wl_res_qualified', 'Qualified'), tone: 'ok' }
        : r.qualified === false ? { label: t('wl_res_out', 'Not qualified'), tone: 'idle' }
          : r.scored && r.rank != null ? { label: t('wl_res_done_tag', 'Scored'), tone: 'ok' }
            : !r.scored ? { label: t('wl_res_unscored', 'Not scored yet'), tone: 'warn' } : null;
    const rm = r.rematch;
    const rematch = !rm || (!rm.pending && rm.total == null) ? null
      : rm.pending ? t('wl_res_rm_wait', 'Rematch not finished') : `${t('wl_res_rm', 'Rematch {n}', { n: rm.total ?? '' })} · ${t('wl_res_rm_all', 'all judges {n}', { n: dash(rm.allJudgeTotal) })}`;
    return {
      entryId: r.entryId, rank: r.rank == null ? '—' : String(r.rank),
      name: rr.byFlight && r.flightNo != null ? `${r.name} · ${t('wl_res_flight', 'Flight {n}', { n: r.flightNo })}` : r.name, team: r.team ?? '',
      total: dash(r.total), part: dash(r.accuracy), presentation: dash(r.presentation), tie: r.tie, bold: r.inCut, tag,
      rematch, canSettle: role === 'CHIEF' && r.tie && !rm?.pending,
    };
  });
  const footer: ResultsView['footer'] = rr.confirmed ? { tone: 'ok', text: t('wl_res_confirmed', "Qualifiers confirmed. Generate the next round's list in TMS (Generate List).") }
    : !rr.qualifyCount ? null
      : rr.tieAtCut ? { tone: 'bad', text: t('wl_res_tie_cut', 'A tie at the cut line must be settled first. The RIC taps Settle tie on a tied athlete.') }
        : !rr.complete ? { tone: 'idle', text: t('wl_res_incomplete', 'Some athletes have not been scored yet.') } : null;
  return {
    title: `${rr.category ?? t('round', 'Round')} · ${t('wl_res_round', '{code}', { code: rr.code })}`,
    sub: join([rr.eventType, rr.ageGroup, rr.gender]),
    cut: rr.qualifyCount ? (rr.byFlight ? t('wl_res_cut_flight', '{n} qualify: the best of each flight', { n: rr.qualifyCount }) : t('wl_res_cut', 'Top {n} qualify (cut line)', { n: rr.qualifyCount })) : rr.isLast ? '' : t('wl_res_no_cut', 'This round has no qualify count. Set it in Rounds and Format.'),
    partLabel: rr.free ? t('wl_tech_short', 'TECH') : t('wl_acc_short', 'ACC'),
    presLabel: t('wl_res_pres', 'Pres.'),
    rankLabel: t('res_rank', 'Rank'),
    athleteLabel: t('athlete', 'Athlete'),
    totalLabel: t('wl_res_total', 'Total'),
    rows,
    showConfirm: role === 'CHIEF' && !rr.confirmed && !!rr.qualifyCount,
    canConfirm: rr.canConfirm,
    canForms: role === 'CHIEF' && !rr.confirmed,
    footer,
  };
}
