// What the venue board shows, from the public feed GET /display/{key} (portal Dec 2026, display.js).
// AUTO follows the ring by itself: call-up, break countdown, live clock, the PK judges' boards, a
// form result, the game result, a no-show / withdrawal message and the cut-off ranking, each for a
// while. CALLUP, LIVECLOCK and RESULT hold one view. Pure, so it is tested without React.
import type { Corner, DisplayCategory, DisplayFeed, DisplayFormScores, DisplayGame, DisplayJudge, DisplayRanking, DisplayResult } from '../api/types';
import { clockView, fmt, type ClockView } from './clock';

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
const OUT_WORD: Record<string, string> = { WITHDRAWN: 'Withdrawn', NO_SHOW: 'No-show', DISQUALIFIED: 'Disqualified' };
/** PK: blue (Chung) first = left, red (Hong) second = right, whatever order the feed sends. */
export const blueFirst = <T extends { corner?: Corner | null }>(xs: T[]) => [...xs].sort((a, b) => rank(a.corner) - rank(b.corner));
const rank = (c?: Corner | null) => (c === 'BLUE' ? 0 : c === 'RED' ? 1 : 2);
const cornerLabel = (c?: Corner) => (c === 'BLUE' ? 'Chung' : c === 'RED' ? 'Hong' : '');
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

export function boardCard(corner: Corner | 'SOLO', title: string, sub: string, judges: DisplayJudge[], win: boolean, free?: boolean): BoardCard {
  let na = 0, np = 0, sa = 0, sp = 0;
  for (const j of judges) {
    if (j.accCounted !== false && j.acc != null) { na++; sa += parseFloat(j.acc); }
    if (j.presCounted !== false && j.pres != null) { np++; sp += parseFloat(j.pres); }
  }
  const aa = na ? sa / na : null, ap = np ? sp / np : null;
  return {
    corner, title, sub, accHead: free ? 'TECH' : 'ACC', win,
    judges: judges.map((j) => ({ seat: String(j.seat), acc: j.acc ?? '', pres: j.pres ?? '', accOff: j.accCounted === false, presOff: j.presCounted === false })),
    aa: f2(aa), ap: f2(ap), tot: f2(na && np ? aa! + ap! : null),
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

function liveClock(cur: DisplayGame, sinceMs: number): { time: string; over: boolean; status: string; tone: Tone } {
  const c = cur.clock;
  if (!c) return { time: '--:--', over: false, status: '', tone: '' };
  const v: ClockView = clockView(c, sinceMs);
  if (v.label === 'Break') return { time: v.text, over: false, status: c.break?.kind === 'BETWEEN_GAMES' ? 'Break' : 'Break between forms', tone: 'wait' };
  const st: Record<string, [string, Tone]> = { READY: ['Ready', 'wait'], RUNNING: ['Scoring', 'go'], PAUSED: ['Paused', 'wait'], DONE: ['Scores in', 'go'], STOPPED: ['Stopped', 'stop'] };
  let [status, tone] = st[c.state] ?? ['', ''];
  if (cur.stage === 'ON_MAT' && c.state !== 'STOPPED') [status, tone] = ['Get ready', 'wait'];
  return { time: v.text, over: v.over, status, tone };
}

function sides(cur: DisplayGame, swap: boolean): BoardSide[] {
  const list = blueFirst(cur.athletes ?? []);
  if (list.length > 1 && swap) list.reverse();
  return list.map((a) => {
    const sc = cur.kind === 'PK' ? pkScore(cur, a.corner) : null;
    return { corner: a.corner, cornerLabel: cornerLabel(a.corner), name: a.name, team: a.team ?? '', avg: sc?.avg ?? null, detail: sc?.detail ?? null,
      win: !!cur.winner && cur.winner === a.corner, lose: !!cur.winner && cur.winner !== a.corner };
  });
}

const formName = (cur: DisplayGame, no: number | null | undefined) => (cur.forms ?? []).find((f) => f.formNo === no)?.name ?? '';

function liveBody(f: DisplayFeed, cur: DisplayGame, sinceMs: number, fixed?: { status: string; tone: Tone }): BoardBody {
  const ck = liveClock(cur, sinceMs);
  const count = cur.formCount ?? cur.forms?.length ?? 0;
  const r = f.mode === 'AUTO' ? cur.released : null;
  const prev = r && r.athletes.length === 1 && r.athletes[0].average != null ? `Form ${r.formNo}: ${r.athletes[0].average}` : '';
  const formLine = [formName(cur, cur.formNo) + (count > 1 && cur.formNo ? ` · form ${cur.formNo}/${count}` : ''), prev].filter(Boolean).join(' · ');
  const callup = f.mode === 'CALLUP';
  return {
    kind: 'live', sides: sides(cur, !!f.swapCorners), formLine,
    time: fixed || callup ? '' : ck.time, over: !fixed && !callup && ck.over,
    status: fixed ? fixed.status : callup ? 'Get ready' : ck.status, tone: fixed ? fixed.tone : callup ? 'wait' : ck.tone,
  };
}

function pkBoards(cur: DisplayGame, sinceMs: number, mode: string): BoardBody {
  const lf = cur.scores![cur.scores!.length - 1];
  const order = blueFirst(cur.athletes ?? []);
  const cards = order.flatMap((a) => {
    const sa = lf.athletes.find((z) => z.corner === a.corner);
    return sa ? [boardCard(a.corner, a.name, a.team ?? '', sa.judges, cur.winner === a.corner, lf.free)] : [];
  });
  return { kind: 'boards', formName: lf.name ?? '', cards, time: mode === 'CALLUP' ? null : clockView(cur.clock, sinceMs).text };
}

function soloResult(r: DisplayResult): BoardBody {
  const one = r.athletes?.[0];
  const cards = (r.forms ?? []).flatMap((f) => (f.athletes[0] ? [boardCard('SOLO', `Form ${f.formNo}`, f.name ?? '', f.athletes[0].judges, false, f.free)] : []));
  return { kind: 'solo', name: one?.name ?? '', final: one?.final ?? one?.total ?? null, rank: one?.rank != null ? `Current rank: ${one.rank}` : null, cards };
}

function pkResult(r: DisplayResult): BoardBody {
  const forms = r.forms ?? [];
  const last = forms[forms.length - 1];
  const many = forms.length > 1;
  const athletes = (['BLUE', 'RED'] as const).flatMap((cn) => {
    const x = r.athletes?.find((z) => z.corner === cn);
    if (!x) return [];
    const fa = last?.athletes.find((z) => z.corner === cn);
    const win = r.winner === cn;
    return [{
      card: boardCard(cn, x.name, x.team ?? '', fa?.judges ?? [], win, last?.free),
      perForm: many ? forms.map((f) => `Form ${f.formNo} ${f.athletes.find((z) => z.corner === cn)?.average ?? '--'}`) : [],
      total: many ? x.final ?? null : null,
      lose: !!r.winner && !win,
    }];
  });
  return { kind: 'pkResult', athletes };
}

function otherResult(r: DisplayResult): BoardBody {
  return {
    kind: 'other',
    sides: blueFirst(r.athletes ?? []).map((x) => {
      const win = r.winner ? r.winner === x.corner : x.rank === 1;
      const show = (x.final ?? x.total) != null && r.kind !== 'PK';
      return { corner: x.corner, cornerLabel: win ? 'WINNER' : cornerLabel(x.corner), name: x.name, team: x.team ?? '', avg: show ? (x.final ?? x.total)! : null, detail: null, win, lose: !!r.winner && !win };
    }),
  };
}

const resultBody = (r: DisplayResult) => (r.kind !== 'PK' && (r.forms ?? []).length ? soloResult(r) : r.kind === 'PK' && (r.forms ?? []).length ? pkResult(r) : otherResult(r));

function rankingBody(rk: DisplayRanking): BoardBody {
  return {
    kind: 'ranking',
    title: rk.status === 'FINAL' ? 'Final ranking' : rk.status === 'TIE' ? 'Tie to be decided' : 'Current ranking',
    done: `${rk.done} of ${rk.total} completed`,
    rows: rk.rows.map((x) => {
      const state = x.status ? OUT_WORD[x.status] ?? 'Result' : null;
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

function formResult(cur: DisplayGame, sinceMs: number): BoardBody {
  const r = cur.released as DisplayFormScores;
  const one = r.athletes.length === 1 ? r.athletes[0] : null;
  const left = breakLeft(cur, sinceMs);
  const cards = blueFirst(r.athletes).map((a) =>
    boardCard(a.corner ?? 'SOLO', one ? `Form ${r.formNo}` : a.name, a.penalty ? `Penalty -${a.penalty}` : one ? '' : a.team ?? '', a.judges, false, r.free));
  const nextName = formName(cur, cur.formNo);
  return {
    kind: 'formRes', title: [one?.name, `Form ${r.formNo} result`, r.name].filter(Boolean).join(' · '),
    score: one?.average ?? null, cards, nextText: `Next: Form ${cur.formNo}${nextName ? ` · ${nextName}` : ''}`, time: left > 0 ? fmt(left) : null,
  };
}

function header(f: DisplayFeed, gameNo: number | string | null | undefined, round: string | null | undefined, category: string | DisplayCategory | null | undefined, result: boolean) {
  return { tournament: f.tournament ?? '', ring: f.ring, gameNo: gameNo == null ? null : String(gameNo), round: round ?? null, category: catLine(category), result };
}

const nextLine = (n: { gameNo: number | string; label?: string | null } | null | undefined) => (n ? `Next: ${n.gameNo} ${n.label ?? ''}`.trim() : null);
const upNext = (cur: DisplayGame | null) => (cur ? { gameNo: cur.gameNo, label: (cur.athletes ?? []).map((a) => a.name).join(' vs ') } : null);

export function buildBoardScreen(f: DisplayFeed, sinceMs: number, hold = HOLD): BoardScreen {
  const cur = f.current;
  const modeLabel = MODE[f.mode] ?? String(f.mode);
  const base = (h: BoardScreen['header'], body: BoardBody, next = nextLine(f.next), sc = ''): BoardScreen =>
    ({ header: h, body, next, modeLabel, scene: sc, ticking: body.kind === 'live' ? !!body.time : body.kind === 'boards' ? body.time != null : body.kind === 'formRes' && body.time != null });
  const curHeader = (result = false) => header(f, cur?.gameNo, cur?.roundName, cur?.category, result);

  if (f.mode === 'AUTO') {
    const s = scene(f, sinceMs, hold);
    if (s === 'none' || !cur && s !== 'result' && s !== 'outcome' && s !== 'ranking') return base(header(f, null, null, null, false), { kind: 'none' }, nextLine(f.next), s);
    if (s === 'result' && f.lastResult) return base(header(f, f.lastResult.gameNo, f.lastResult.roundName, f.lastResult.category ?? cur?.category, true), resultBody(f.lastResult), nextLine(upNext(cur)), s);
    if (s === 'outcome' && f.lastOutcome) {
      const x = f.lastOutcome;
      const word = OUT_WORD[x.outcome] ?? 'Result';
      const win = x.winner ? (x.athletes ?? []).find((a) => a.corner === x.winner) : null;
      const out = (x.athletes ?? []).filter((a) => a !== win).map((a) => a.name);
      const body: BoardBody = win ? { kind: 'message', title: `${win.name} wins`, sub: `${out.join(', ')} · ${word}` } : { kind: 'message', title: out.join(', '), sub: word };
      return base(header(f, x.gameNo, null, x.category, true), body, nextLine(upNext(cur)), s);
    }
    if (s === 'ranking' && f.ranking) return base(header(f, null, f.ranking.roundName, f.ranking.category, false), rankingBody(f.ranking), nextLine(upNext(cur)), s);
    if (!cur) return base(header(f, null, null, null, false), { kind: 'none' }, nextLine(f.next), s);
    if (s === 'formres') return base(curHeader(true), formResult(cur, sinceMs), nextLine(f.next), s);
    if (s === 'wait' || s === 'tie') {
      if (pkBoardsNow(cur)) return base(curHeader(), pkBoards(cur, sinceMs, f.mode), nextLine(f.next), s);
      return base(curHeader(), liveBody(f, cur, sinceMs, { status: s === 'tie' ? 'Tie: waiting for the chief referee' : 'Waiting for the result', tone: 'wait' }), nextLine(f.next), s);
    }
    if (s === 'ready') return base(curHeader(), liveBody(f, cur, sinceMs, { status: 'Get ready', tone: 'wait' }), nextLine(f.next), s);
    if (s === 'play' && pkBoardsNow(cur)) return base(curHeader(), pkBoards(cur, sinceMs, f.mode), nextLine(f.next), s);
    return base(curHeader(), liveBody(f, cur, sinceMs), nextLine(f.next), s);
  }

  const r = f.lastResult;
  if (!cur) return base(header(f, null, null, null, false), { kind: 'none' });
  if (f.mode === 'RESULT' && r) return base(header(f, r.gameNo, r.roundName, r.category ?? cur.category, true), resultBody(r));
  if (cur.kind === 'PK' && f.mode !== 'CALLUP' && (cur.scores ?? []).length) return base(curHeader(), pkBoards(cur, sinceMs, f.mode));
  return base(curHeader(), liveBody(f, cur, sinceMs));
}
