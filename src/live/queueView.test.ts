import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cutoffOpCurrent, cutoffReview, opState } from './__fixtures__/console';
import { buildConsoleView, type ConsoleViewInput } from './consoleView';
import { buildQueueExtras, CAT_COLORS, catOf, resetCatColors, seatBaseText, seatReady, seatText } from './queueView';

const input = (p: Partial<ConsoleViewInput> = {}): ConsoleViewInput => ({ state: opState(cutoffOpCurrent), review: null, role: 'OPERATOR', conn: true, sinceRecvMs: 0, ...p });
const shown = (v: ReturnType<typeof buildConsoleView>) => Object.keys(v.actions).sort();
const W = { name: 'RECOGNIZED INDIVIDUAL WANITA', ageGroup: 'Cadet', gender: 'Female' };
const L = { name: 'RECOGNIZED INDIVIDUAL LELAKI', ageGroup: 'Cadet', gender: 'Male' };

test('category: same key and colour for the same category; text skips blanks', () => {
  resetCatColors();
  assert.equal(catOf(W)?.key, catOf({ ...W, round: 'FINAL' })?.key);
  assert.equal(catOf(W)?.color, CAT_COLORS[0]);
  assert.equal(catOf(L)?.color, CAT_COLORS[1]); // a different category takes the next colour
  assert.equal(catOf({ ...W, round: 'FINAL' })?.color, CAT_COLORS[0]);
  assert.equal(catOf({ name: 'A', gender: 'Male' })?.text, 'A · Male');
  assert.equal(catOf(null), null);
});

test('queue: held games that play next come first; a new category gets a gap and an alert', () => {
  const st = {
    ...opState(cutoffOpCurrent),
    next: [
      { gameId: 'g-2', gameNo: 2, label: 'TWO', kind: 'CUTOFF' as const, cat: W },
      { gameId: 'g-3', gameNo: 3, label: 'THREE', kind: 'CUTOFF' as const, cat: L },
      { gameId: 'g-4', gameNo: 4, label: 'FOUR', kind: 'PK' as const, cat: L, scheduled: true },
    ],
    held: [
      { gameId: 'g-9', gameNo: 9, label: 'NINE', cat: { ...W, round: 'FINAL' }, reason: 'Injured', pending: true },
      { gameId: 'g-8', gameNo: 8, label: 'EIGHT', cat: W, reason: null },
    ],
    pending: { count: 2, rounds: [{ name: 'A' }, { name: 'B' }] },
  };
  const x = buildQueueExtras(st, 'OPERATOR', { canHold: true });
  assert.deepEqual(x.next.map((r) => [r.gameNo, r.pending, r.newCat, r.canHold]), [['9', true, false, false], ['2', false, false, true], ['3', false, true, true], ['4', false, false, false]]);
  assert.equal(x.catAlert, null); // next game (2) is the same category as the one on the mat
  assert.deepEqual(x.held.map((h) => [h.gameNo, h.reason, h.pending, h.sub]), [['9', 'Injured', true, 'RECOGNIZED INDIVIDUAL WANITA · Cadet · Female · FINAL'], ['8', null, false, 'RECOGNIZED INDIVIDUAL WANITA · Cadet · Female']]);
  assert.equal(x.pending, null); // operator: no confirmation alert
  const chief = buildQueueExtras({ ...st, next: st.next.slice(1) }, 'CHIEF', { canHold: true });
  assert.match(chief.catAlert ?? '', /^Next game 3 is another category: RECOGNIZED INDIVIDUAL LELAKI · Cadet · Male\./);
  assert.equal(chief.pending?.count, 2);
  assert.match(chief.pending?.text ?? '', /\(2\): A; B\./);
});

test('seat text follows the device; ready = signed in and online', () => {
  assert.equal(seatText({ status: 'OFFLINE', ageSec: 30, online: false }, 'ON_MAT'), 'Offline · 30 s ago');
  assert.equal(seatText({ status: 'OFFLINE', ageSec: 300, online: false, unsent: 2 }, 'ON_MAT'), 'Offline · 5 min ago (2 unsent)');
  assert.equal(seatText({ status: 'EMPTY', online: false }, 'ON_MAT'), 'Not signed in');
  assert.equal(seatText({ status: 'WAITING', online: true }, 'ON_MAT'), 'Ready');
  assert.equal(seatText({ status: 'WAITING', online: true }, 'SCORING_OPEN'), 'Ready · no entry yet');
  assert.equal(seatText({ status: 'DRAFT', online: true }, 'SCORING_OPEN'), 'Scoring…');
  assert.equal(seatReady({ status: 'EMPTY', online: false }), false);
  const v = buildConsoleView(input());
  assert.deepEqual([v.readyCount, v.notReady], [2, [3]]);
});

test('clock buttons: none once stopped, none when the time ran out; hold and forms on the mat', () => {
  const stopped = buildConsoleView(input({ state: opState(cutoffOpCurrent, { clock: { state: 'STOPPED', running: false, remainingMs: 0, elapsedMs: 5000 } }) }));
  assert.deepEqual(shown(stopped), ['more']);
  assert.equal(stopped.stoppedNote, 'Timer stopped at 0:05. Judges now give the presentation score.');
  const done = buildConsoleView(input({ state: opState(cutoffOpCurrent, { clock: { state: 'DONE', running: false, remainingMs: 0, elapsedMs: 90000 } }) }));
  assert.ok(!done.actions.stop && !done.actions.pause);
  const onMat = { stage: 'ON_MAT' as const, scoringOpen: false, clock: { state: 'READY', running: false, remainingMs: 90000, elapsedMs: 0 } };
  const st = { ...opState(cutoffOpCurrent, onMat), settings: { formOverride: true }, round: { id: 77, name: 'FINAL' } };
  assert.deepEqual(shown(buildConsoleView(input({ state: st }))), ['gameForms', 'hold', 'more', 'noshow', 'start', 'withdraw']);
  const chief = buildConsoleView(input({ state: st, role: 'CHIEF' }));
  assert.ok(chief.actions.roundForms);
  assert.equal(chief.roundId, 77);
});

test('board: averages per part and why a figure was dropped', () => {
  const rv = structuredClone(cutoffReview);
  const a = rv.forms[0].athletes[0];
  a.accAverage = 4.5; a.presAverage = '2.80';
  a.judges[0] = { ...a.judges[0], counted: true, accCounted: false, accExcluded: 'HIGH' };
  const v = buildConsoleView(input({ review: rv }));
  assert.deepEqual([v.board[0].accAverage, v.board[0].presAverage], ['4.50', '2.80']);
  const r = v.board[0].rows.find((x) => x.seat === a.judges[0].seat);
  assert.equal(r?.accWhy, 'HIGH');
  assert.equal(v.dropped, true);
});

test('category colours: next palette colour in order of first appearance, plan first, then the queue', () => {
  resetCatColors();
  const M = { name: 'MIXED', ageGroup: 'Senior', gender: 'Mixed' };
  const st = {
    ...opState(cutoffOpCurrent),
    category: { name: L.name, ageGroup: L.ageGroup, gender: L.gender },
    plan: [
      { cat: W, kind: 'CUTOFF' as const, first: 1, last: 4, left: 0, total: 4 },
      { cat: L, kind: 'CUTOFF' as const, first: 5, last: 9, left: 3, total: 5 },
      { cat: M, kind: 'PK' as const, first: 10, last: 12, left: 3, total: 3 },
    ],
    next: [{ gameId: 'g-6', gameNo: 6, label: 'SIX', kind: 'CUTOFF' as const, cat: L }, { gameId: 'g-10', gameNo: 10, label: 'TEN', kind: 'PK' as const, cat: M }],
    held: [],
  };
  const x = buildQueueExtras(st, 'OPERATOR', { canHold: true });
  assert.deepEqual(x.nowCat?.color, CAT_COLORS[1]); // plan order: W = 0, L = 1, M = 2
  assert.deepEqual(x.next.map((r) => r.cat?.color), [CAT_COLORS[1], CAT_COLORS[2]]);
  assert.deepEqual(x.plan?.rows.map((r) => r.color), [CAT_COLORS[0], CAT_COLORS[1], CAT_COLORS[2]]);
  // a colour never changes once given: the first category leaves the plan and the queue, the others keep theirs
  const later = buildQueueExtras({ ...st, plan: st.plan.slice(1) }, 'OPERATOR', { canHold: true });
  assert.deepEqual(later.plan?.rows.map((r) => r.color), [CAT_COLORS[1], CAT_COLORS[2]]);
  assert.equal(catOf(W)?.color, CAT_COLORS[0]);
  // no plan, fresh session: first seen = the mat, then the queue
  resetCatColors();
  const a = buildQueueExtras({ ...st, plan: undefined }, 'OPERATOR', { canHold: true });
  assert.deepEqual([a.nowCat?.color, a.next[1].cat?.color], [CAT_COLORS[0], CAT_COLORS[1]]);
  assert.equal(a.plan, null);
  resetCatColors();
  // the 9th category repeats the set
  const nine = Array.from({ length: 9 }, (_, i) => ({ cat: { name: `C${i}` }, kind: 'PK' as const, first: i, last: i, left: 1, total: 1 }));
  const many = buildQueueExtras({ ...st, plan: nine }, 'OPERATOR', { canHold: true }).plan!;
  assert.equal(many.rows[8].color, CAT_COLORS[0]);
});

test('plan card: only with more than one category; done / now / queued tags and the games line', () => {
  const st = {
    ...opState(cutoffOpCurrent),
    category: { name: L.name, ageGroup: L.ageGroup, gender: L.gender },
    plan: [{ cat: W, kind: 'CUTOFF' as const, first: 1, last: 4, left: 0, total: 4 }, { cat: L, kind: 'CUTOFF' as const, first: 5, last: 9, left: 3, total: 5 }, { cat: { name: 'MIXED' }, kind: 'PK' as const, first: 10, last: 12, left: 3, total: 3 }],
  };
  const p = buildQueueExtras(st, 'OPERATOR', { canHold: true }).plan!;
  assert.equal(p.title, 'This ring by category');
  assert.deepEqual(p.rows.map((r) => [r.cat, r.sub, r.tag.label, r.now]), [
    ['RECOGNIZED INDIVIDUAL WANITA · Cadet · Female', 'Cut-off · games 1-4 · 0 of 4 left', 'Done', false],
    ['RECOGNIZED INDIVIDUAL LELAKI · Cadet · Male', 'Cut-off · games 5-9 · 3 of 5 left', 'Now', true],
    ['MIXED', 'Head to head · games 10-12 · 3 of 3 left', 'Queued', false],
  ]);
  assert.equal(buildQueueExtras({ ...st, plan: st.plan.slice(0, 1) }, 'OPERATOR', { canHold: true }).plan, null);
});

test('referee tile text comes from the server texts, the unsent count too', () => {
  const t = (key: string, _fallback: string, params?: Record<string, string | number>) => `[${key}${params ? ` ${Object.values(params).join(',')}` : ''}]`;
  assert.equal(seatText({ status: 'OFFLINE', ageSec: 300, online: false, unsent: 2 }, 'ON_MAT', t), '[j_OFFLINE_AGO 5 min] ([tile_unsent 2])');
  assert.equal(seatText({ status: 'WAITING', online: true }, 'SCORING_OPEN', t), '[j_READY_OPEN]');
  assert.equal(seatBaseText({ status: 'DRAFT', online: true, unsent: 1 } as never, 'SCORING_OPEN', t), '[j_SCORING]');
  assert.equal(seatBaseText({ status: 'EMPTY', online: false }, 'ON_MAT'), 'Not signed in');
});
