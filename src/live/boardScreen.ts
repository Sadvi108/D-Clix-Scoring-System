// What the venue board shows, from the public feed GET /display/{key} (portal Dec 2026, display.js).
// AUTO follows the ring by itself: call-up, break countdown, live clock, the PK judges' boards, a
// form result, the game result, a no-show / withdrawal message and the cut-off ranking, each for a
// while. CALLUP, LIVECLOCK and RESULT hold one view. Pure, so it is tested without React.
import type { Corner, DisplayCategory, DisplayFeed, DisplayFormScores, DisplayGame, DisplayJudge, DisplayRanking, DisplayResult } from '../api/types';
import { clockView, fmt, fmtUp, type ClockView } from './clock';
import { fill, type TextFn } from './textFn';

export interface BoardJudge { seat: string; acc: string; pres: string; accOff: boolean; presOff: boolean }
/** One referee table: a column per judge (acc / pres), averages of the counted figures and the total. */
export interface BoardCard { corner: Corner | 'SOLO'; title: string; sub: string; accHead: string; judges: BoardJudge[]; aa: string; ap: string; tot: string; win: boolean }
export interface BoardSide { corner: Corner; cornerLabel: string; name: string; team: string; avg: string | null; detail: string | null; win: boolean; lose: boolean }
export type Tone = 'wait' | 'go' | 'stop' | '';

export type BoardBody =
  | { kind: 'none' }
  | { kind: 'live'; sides: BoardSide[]; formLine: string; time: string; over: boolean; status: string; tone: Tone }
  | { kind: 'boards'; formName: string; cards: BoardCard[]; time: string | null }
  | { kind: 'solo'; name: string; final: string | null; rank: string | null; cards: BoardCard[] }
  | { kind: 'pkResult'; athletes: { card: BoardCard; perForm: string[]; total: string | null; lose: boolean }[] }
  | { kind: 'other'; sides: BoardSide[] }
  | { kind: 'formRes'; title: string; score: string | null; cards: BoardCard[]; nextText: string; time: string | null }
  | { kind: 'message'; title: string; sub: string }
  | { kind: 'ranking'; title: string; done: string; rows: { rank: string; name: string; team: string; total: string | null; acc: string | null; pres: string | null; state: string | null; qualified: boolean; latest: boolean; top: boolean }[] };

export interface BoardScreen {
  header: { tournament: string; ring: string; gameNo: string | null; round: string | null; category: string; result: boolean };
  body: BoardBody;
  next: string | null;
  modeLabel: string;
  /** AUTO: what the ring is doing (none, play, ready, break, wait, tie, formres, result, outcome, ranking). */
  scene: string;
  /** Something on screen counts down or up: move it every 250 ms. */
  ticking: boolean;
}

export const HOLD = { form: 15000, game: 25000, rank: 15000 };
const MODE: Record<string, string> = { AUTO: 'Auto', CALLUP: 'Call-up', LIVECLOCK: 'Live clock', RESULT: 'Result' };
/** Outcome / ranking status -> [server text key, English]. STOPPED only comes with the ranking rows. */
const OUT_KEY: Record<string, [string, string]> = {
  WITHDRAWN: ['wl_d_withdrawn', 'Withdrawn'], NO_SHOW: ['wl_d_noshow', 'No-show'], DISQUALIFIED: ['wl_d_dq', 'Disqualified'], STOPPED: ['wl_d_stopped', 'Stopped'],
};
const outWord = (t: TextFn, k: string | null | undefined) => { const w = k ? OUT_KEY[k] : null; return w ? t(w[0], w[1]) : t('wl_d_result', 'Result'); };
/** PK: blue (Chung) first = left, red (Hong) second = right, whatever order the feed sends. */
export const blueFirst = <T extends { corner?: Corner | null }>(xs: T[]) => [...xs].sort((a, b) => rank(a.corner) - rank(b.corner));
const rank = (c?: Corner | null) => (c === 'BLUE' ? 0 : c === 'RED' ? 1 : 2);
const cornerLabel = (t: TextFn, c?: Corner) => (c === 'BLUE' ? t('corner_BLUE', 'Chung') : c === 'RED' ? t('corner_RED', 'Hong') : '');
const formN = (t: TextFn, n: number | string) => t('wl_form_n', 'Form {n}', { n });
const f2 = (x: number | null) => (x == null ? '--' : x.toFixed(2));

/** Event, age group, gender and category, each once. */
export function catLine(c: string | DisplayCategory | null | undefined): string {
  if (!c) return '';
  if (typeof c === 'string') return c;
  const seen = new Set<string>();
  return [c.event, c.ageGroup, c.gender, c.name].filter((x): x is string => {
    const k = String(x ?? '').trim().toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  }).join(' · ');
}

/**
 * One referee table. A penalty is taken off the total shown (so it matches the figure the winner is
 * decided on) and is named under the title, unless the sub line already says it.
 */
export function boardCard(corner: Corner | 'SOLO', title: string, sub: string, judges: DisplayJudge[], win: boolean, free?: boolean, pen?: string | number | null, t: TextFn = fill): BoardCard {
  let na = 0, np = 0, sa = 0, sp = 0;
  for (const j of judges) {
    if (j.accCounted !== false && j.acc != null) { na++; sa += parseFloat(j.acc); }
    if (j.presCounted !== false && j.pres != null) { np++; sp += parseFloat(j.pres); }
  }
  const aa = na ? sa / na : null, ap = np ? sp / np : null;
  const pv = pen != null && parseFloat(String(pen)) > 0 ? parseFloat(String(pen)) : 0;
  const ptxt = pv ? t('wl_d_penalty', 'Penalty -{v}', { v: pen as string | number }) : '';
  if (ptxt && !sub.includes(ptxt)) sub = sub ? `${sub} · ${ptxt}` : ptxt;
  return {
    corner, title, sub, accHead: free ? t('wl_tech_short', 'TECH') : t('wl_acc_short', 'ACC'), win,
    judges: judges.map((j) => ({ seat: String(j.seat), acc: j.acc ?? '', pres: j.pres ?? '', accOff: j.accCounted === false, presOff: j.presCounted === false })),
    aa: f2(aa), ap: f2(ap), tot: f2(na && np ? Math.max(0, aa! + ap! - pv) : null),
  };
}

/** PK: average of every form already public for one corner, with each judge's total ("(x)" = not counted). */
function pkScore(cur: DisplayGame, corner: Corner) {
  let n = 0, sum = 0;
  const js: string[] = [];
  for (const f of cur.scores ?? []) {
    for (const a of f.athletes) {
      if (a.corner === corner && a.average != null) {
        n++; sum += parseFloat(a.average);
        js.push(a.judges.map((j) => (j.counted === false ? `(${j.total})` : String(j.total ?? ''))).join(' '));
      }
    }
  }
  return n ? { avg: (sum / n).toFixed(2), detail: js.join('  |  ') } : null;
}

function liveClock(cur: DisplayGame, sinceMs: number, t: TextFn): { time: string; over: boolean; status: string; tone: Tone } {
  const c = cur.clock;
  if (!c) return { time: '--:--', over: false, status: '', tone: '' };
  const v: ClockView = clockView(c, sinceMs, t);
  if (v.isBreak) return { time: v.text, over: false, status: c.break?.kind === 'BETWEEN_GAMES' ? t('wl_break', 'Break') : t('wl_break_forms', 'Break between forms'), tone: 'wait' };
  const st: Record<string, [string, Tone]> = {
    READY: [t('wl_clk_READY', 'Ready'), 'wait'], RUNNING: [t('wl_d_scoring', 'Scoring'), 'go'], PAUSED: [t('wl_clk_PAUSED', 'Paused'), 'wait'],
    DONE: [t('wl_d_scores_in', 'Scores in'), 'go'], STOPPED: [t('wl_game_stopped', 'Timer stopped'), 'stop'],
  };
  let [status, tone] = st[c.state] ?? ['', ''];
  if (cur.stage === 'ON_MAT' && c.state !== 'STOPPED') [status, tone] = [t('wl_d_ready', 'Get ready'), 'wait'];
  // The form clock counts up from 0; red once past the planned time plus the allowance (whole seconds).
  const elapsed = (c.elapsedMs ?? 0) + (c.running ? Math.max(0, sinceMs) : 0);
  const over = c.overAfterSec != null && Math.floor(elapsed / 1000) > c.overAfterSec;
  return { time: fmtUp(elapsed), over, status, tone };
}

function sides(cur: DisplayGame, swap: boolean, t: TextFn): BoardSide[] {
  const list = blueFirst(cur.athletes ?? []);
  if (list.length > 1 && swap) list.reverse();
  return list.map((a) => {
    const sc = cur.kind === 'PK' ? pkScore(cur, a.corner) : null;
    return { corner: a.corner, cornerLabel: cornerLabel(t, a.corner), name: a.name, team: a.team ?? '', avg: sc?.avg ?? null, detail: sc?.detail ?? null,
      win: !!cur.winner && cur.winner === a.corner, lose: !!cur.winner && cur.winner !== a.corner };
  });
}

const formName = (cur: DisplayGame, no: number | null | undefined) => (cur.forms ?? []).find((f) => f.formNo === no)?.name ?? '';

function liveBody(f: DisplayFeed, cur: DisplayGame, sinceMs: number, t: TextFn, fixed?: { status: string; tone: Tone }): BoardBody {
  const ck = liveClock(cur, sinceMs, t);
  const count = cur.formCount ?? cur.forms?.length ?? 0;
  const r = f.mode === 'AUTO' ? cur.released : null;
  const prev = r && r.athletes.length === 1 && r.athletes[0].average != null ? `${formN(t, r.formNo)}: ${r.athletes[0].average}` : '';
  const formLine = [formName(cur, cur.formNo) + (count > 1 && cur.formNo ? ` · ${t('wl_form_x_of', 'form {n}/{m}', { n: cur.formNo, m: count })}` : ''), prev].filter(Boolean).join(' · ');
  const callup = f.mode === 'CALLUP';
  return {
    kind: 'live', sides: sides(cur, !!f.swapCorners, t), formLine,
    time: fixed || callup ? '' : ck.time, over: !fixed && !callup && ck.over,
    status: fixed ? fixed.status : callup ? t('wl_d_ready', 'Get ready') : ck.status, tone: fixed ? fixed.tone : callup ? 'wait' : ck.tone,
  };
}

function pkBoards(cur: DisplayGame, sinceMs: number, mode: string, t: TextFn): BoardBody {
  const lf = cur.scores![cur.scores!.length - 1];
  const order = blueFirst(cur.athletes ?? []);
  const cards = order.flatMap((a) => {
    const sa = lf.athletes.find((z) => z.corner === a.corner);
    return sa ? [boardCard(a.corner, a.name, a.team ?? '', sa.judges, cur.winner === a.corner, lf.free, sa.penalty, t)] : [];
  });
  return { kind: 'boards', formName: lf.name ?? '', cards, time: mode === 'CALLUP' ? null : clockView(cur.clock, sinceMs, t).text };
}

function soloResult(r: DisplayResult, t: TextFn): BoardBody {
  const one = r.athletes?.[0];
  const cards = (r.forms ?? []).flatMap((f) => (f.athletes[0] ? [boardCard('SOLO', formN(t, f.formNo), f.name ?? '', f.athletes[0].judges, false, f.free, f.athletes[0].penalty, t)] : []));
  return { kind: 'solo', name: one?.name ?? '', final: one?.final ?? one?.total ?? null, rank: one?.rank != null ? t('wl_d_rank', 'Current rank: {n}', { n: one.rank }) : null, cards };
}

function pkResult(r: DisplayResult, t: TextFn): BoardBody {
  const forms = r.forms ?? [];
  const last = forms[forms.length - 1];
  const many = forms.length > 1;
  const athletes = (['BLUE', 'RED'] as const).flatMap((cn) => {
    const x = r.athletes?.find((z) => z.corner === cn);
    if (!x) return [];
    const fa = last?.athletes.find((z) => z.corner === cn);
    const win = r.winner === cn;
    return [{
      card: boardCard(cn, x.name, x.team ?? '', fa?.judges ?? [], win, last?.free, fa?.penalty, t),
      perForm: many ? forms.map((f) => `${formN(t, f.formNo)} ${f.athletes.find((z) => z.corner === cn)?.average ?? '--'}`) : [],
      total: many ? x.final ?? null : null,
      lose: !!r.winner && !win,
    }];
  });
  return { kind: 'pkResult', athletes };
}

function otherResult(r: DisplayResult, t: TextFn): BoardBody {
  return {
    kind: 'other',
    sides: blueFirst(r.athletes ?? []).map((x) => {
      const win = r.winner ? r.winner === x.corner : x.rank === 1;
      const show = (x.final ?? x.total) != null && r.kind !== 'PK';
      return { corner: x.corner, cornerLabel: win ? t('winner', 'WINNER') : cornerLabel(t, x.corner), name: x.name, team: x.team ?? '', avg: show ? (x.final ?? x.total)! : null, detail: null, win, lose: !!r.winner && !win };
    }),
  };
}

const resultBody = (r: DisplayResult, t: TextFn) => (r.kind !== 'PK' && (r.forms ?? []).length ? soloResult(r, t) : r.kind === 'PK' && (r.forms ?? []).length ? pkResult(r, t) : otherResult(r, t));

function rankingBody(rk: DisplayRanking, t: TextFn): BoardBody {
  return {
    kind: 'ranking',
    title: rk.status === 'FINAL' ? t('wl_d_rk_final', 'Final ranking') : rk.status === 'TIE' ? t('wl_d_rk_tie', 'Tie to be decided') : t('wl_d_rk_title', 'Current ranking'),
    done: t('wl_d_rk_done', '{n} of {m} completed', { n: rk.done, m: rk.total }),
    rows: rk.rows.map((x) => {
      const state = x.status ? outWord(t, x.status) : null;
      return { rank: x.rank == null ? '-' : String(x.rank), name: x.name, team: x.team ?? '', total: !state && x.total != null ? x.total : null, acc: !state ? x.acc ?? null : null, pres: !state ? x.pres ?? null : null, state, qualified: !!x.qualified, latest: !!x.latest, top: x.rank != null && x.rank <= 3 && rk.status === 'FINAL' };
    }),
  };
}

// ---- AUTO: what the ring is doing now ----
const since = (x: { agoMs?: number | null } | null | undefined, sinceMs: number) => (x && x.agoMs != null ? x.agoMs + sinceMs : null);
const breakLeft = (cur: DisplayGame | null, sinceMs: number) => {
  const b = cur?.clock?.break;
  return b && b.remainingMs != null ? Math.max(0, b.remainingMs - sinceMs) : 0;
};

function justEnded(f: DisplayFeed, cur: DisplayGame | null, sinceMs: number, hold: typeof HOLD) {
  let best: { type: 'result' | 'outcome'; ago: number } | null = null;
  for (const [type, x] of [['result', f.lastResult], ['outcome', f.lastOutcome]] as const) {
    const a = since(x, sinceMs);
    if (!x || a == null || a >= hold.game || (cur && cur.gameNo === x.gameNo)) continue;
    if (!best || a < best.ago) best = { type, ago: a };
  }
  return best;
}

function rankingNow(f: DisplayFeed, cur: DisplayGame | null, sinceMs: number, hold: typeof HOLD) {
  const rk = f.ranking, a = since(rk, sinceMs);
  if (!rk || !hold.rank || a == null || a < hold.game || (cur && cur.gameNo === rk.gameNo)) return false;
  if (a < hold.game + hold.rank) return true;
  return rk.status !== 'PROGRESS' && (!cur || (!!cur.kind && !cur.released && !((cur.formNo ?? 0) > 1)));
}

export function scene(f: DisplayFeed, sinceMs: number, hold = HOLD): string {
  const cur = f.current;
  const end = justEnded(f, cur, sinceMs, hold);
  if (!cur) return end ? end.type : rankingNow(f, cur, sinceMs, hold) ? 'ranking' : 'none';
  if (cur.stage === 'SCORING_OPEN') return 'play';
  if (cur.stage === 'JUDGES_SENT' || cur.stage === 'WITH_CHIEF') return cur.tie && cur.tie !== 'NONE' ? 'tie' : 'wait';
  if (cur.clock?.state === 'STOPPED') return 'play';
  const rel = since(cur.released, sinceMs);
  if (cur.released && rel != null && rel < hold.form) return 'formres';
  if (end) return end.type;
  if (rankingNow(f, cur, sinceMs, hold)) return 'ranking';
  return breakLeft(cur, sinceMs) > 0 ? 'break' : 'ready';
}

const pkBoardsNow = (cur: DisplayGame) => {
  const s = cur.scores ?? [];
  return cur.kind === 'PK' && s.length > 0 && s[s.length - 1].formNo === cur.formNo;
};

function formResult(cur: DisplayGame, sinceMs: number, t: TextFn): BoardBody {
  const r = cur.released as DisplayFormScores;
  const one = r.athletes.length === 1 ? r.athletes[0] : null;
  const left = breakLeft(cur, sinceMs);
  const cards = blueFirst(r.athletes).map((a) =>
    boardCard(a.corner ?? 'SOLO', one ? formN(t, r.formNo) : a.name, a.penalty ? t('wl_d_penalty', 'Penalty -{v}', { v: a.penalty }) : one ? '' : a.team ?? '', a.judges, false, r.free, a.penalty, t));
  const nextName = formName(cur, cur.formNo);
  return {
    kind: 'formRes', title: [one?.name, t('wl_d_formres', 'Form {n} result', { n: r.formNo }), r.name].filter(Boolean).join(' · '),
    score: one?.average ?? null, cards, nextText: t('wl_d_nextform', 'Next: {name}', { name: formN(t, cur.formNo ?? '') + (nextName ? ` · ${nextName}` : '') }), time: left > 0 ? fmt(left) : null,
  };
}

function header(f: DisplayFeed, gameNo: number | string | null | undefined, round: string | null | undefined, category: string | DisplayCategory | null | undefined, result: boolean) {
  return { tournament: f.tournament ?? '', ring: f.ring, gameNo: gameNo == null ? null : String(gameNo), round: round ?? null, category: catLine(category), result };
}

const nextLineT = (t: TextFn, n: { gameNo: number | string; label?: string | null } | null | undefined) => (n ? t('wl_d_next', 'Next: {n} {label}', { n: n.gameNo, label: n.label ?? '' }).trim() : null);
const upNext = (cur: DisplayGame | null) => (cur ? { gameNo: cur.gameNo, label: (cur.athletes ?? []).map((a) => a.name).join(' vs ') } : null);

export function buildBoardScreen(f: DisplayFeed, sinceMs: number, hold = HOLD, t: TextFn = fill): BoardScreen {
  const nextLine = (n: Parameters<typeof nextLineT>[1]) => nextLineT(t, n);
  const cur = f.current;
  const modeLabel = MODE[f.mode] ?? String(f.mode);
  const base = (h: BoardScreen['header'], body: BoardBody, next = nextLine(f.next), sc = ''): BoardScreen =>
    ({ header: h, body, next, modeLabel, scene: sc, ticking: body.kind === 'live' ? !!body.time : body.kind === 'boards' ? body.time != null : body.kind === 'formRes' && body.time != null });
  const curHeader = (result = false) => header(f, cur?.gameNo, cur?.roundName, cur?.category, result);

  if (f.mode === 'AUTO') {
    const s = scene(f, sinceMs, hold);
    if (s === 'none' || !cur && s !== 'result' && s !== 'outcome' && s !== 'ranking') return base(header(f, null, null, null, false), { kind: 'none' }, nextLine(f.next), s);
    if (s === 'result' && f.lastResult) return base(header(f, f.lastResult.gameNo, f.lastResult.roundName, f.lastResult.category ?? cur?.category, true), resultBody(f.lastResult, t), nextLine(upNext(cur)), s);
    if (s === 'outcome' && f.lastOutcome) {
      const x = f.lastOutcome;
      const word = outWord(t, x.outcome);
      const win = x.winner ? (x.athletes ?? []).find((a) => a.corner === x.winner) : null;
      const out = (x.athletes ?? []).filter((a) => a !== win).map((a) => a.name);
      const body: BoardBody = win ? { kind: 'message', title: t('wl_d_wins', '{name} wins', { name: win.name }), sub: `${out.join(', ')} · ${word}` } : { kind: 'message', title: out.join(', '), sub: word };
      return base(header(f, x.gameNo, null, x.category, true), body, nextLine(upNext(cur)), s);
    }
    if (s === 'ranking' && f.ranking) return base(header(f, null, f.ranking.roundName, f.ranking.category, false), rankingBody(f.ranking, t), nextLine(upNext(cur)), s);
    if (!cur) return base(header(f, null, null, null, false), { kind: 'none' }, nextLine(f.next), s);
    if (s === 'formres') return base(curHeader(true), formResult(cur, sinceMs, t), nextLine(f.next), s);
    if (s === 'wait' || s === 'tie') {
      if (pkBoardsNow(cur)) return base(curHeader(), pkBoards(cur, sinceMs, f.mode, t), nextLine(f.next), s);
      return base(curHeader(), liveBody(f, cur, sinceMs, t, { status: s === 'tie' ? t('wl_d_tie', 'Tie: waiting for the RIC') : t('wl_d_wait_result', 'Waiting for the result'), tone: 'wait' }), nextLine(f.next), s);
    }
    if (s === 'ready') return base(curHeader(), liveBody(f, cur, sinceMs, t, { status: t('wl_d_ready', 'Get ready'), tone: 'wait' }), nextLine(f.next), s);
    if (s === 'play' && pkBoardsNow(cur)) return base(curHeader(), pkBoards(cur, sinceMs, f.mode, t), nextLine(f.next), s);
    return base(curHeader(), liveBody(f, cur, sinceMs, t), nextLine(f.next), s);
  }

  const r = f.lastResult;
  if (!cur) return base(header(f, null, null, null, false), { kind: 'none' });
  if (f.mode === 'RESULT' && r) return base(header(f, r.gameNo, r.roundName, r.category ?? cur.category, true), resultBody(r, t));
  if (cur.kind === 'PK' && f.mode !== 'CALLUP' && (cur.scores ?? []).length) return base(curHeader(), pkBoards(cur, sinceMs, f.mode, t));
  return base(curHeader(), liveBody(f, cur, sinceMs, t));
}
