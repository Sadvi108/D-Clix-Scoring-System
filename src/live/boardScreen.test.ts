import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DisplayFeed, DisplayGame } from '../api/types';
import { boardCard, buildBoardScreen, catLine, scene } from './boardScreen';

const clock = (p: Partial<NonNullable<DisplayGame['clock']>> = {}) => ({ state: 'RUNNING', running: true, plannedSec: 90, elapsedMs: 20000, remainingMs: 70000, timeUp: false, ...p });
const cutCur: DisplayGame = {
  gameId: 'g-3', gameNo: 3, kind: 'CUTOFF', stage: 'SCORING_OPEN', formNo: 1, formCount: 2, roundName: 'Final',
  category: { event: 'POOMSAE INDIVIDUAL', name: 'RECOGNIZED INDIVIDUAL', ageGroup: 'Junior', gender: 'Male' },
  athletes: [{ corner: 'SOLO', entryId: 1, name: 'SAMPLE SOLO', team: 'TEAM' }],
  forms: [{ formNo: 1, name: 'Freestyle Poomsae' }, { formNo: 2, name: 'Form 3' }], clock: clock(),
};
const judges = [
  { seat: 1, acc: '5.0', pres: '3.6', total: '8.6', counted: true, accCounted: true, presCounted: true },
  { seat: 2, acc: '4.9', pres: '3.6', total: '8.5', counted: true, accCounted: true, presCounted: true },
  { seat: 3, acc: '4.8', pres: '3.6', total: '8.4', counted: false, accCounted: false, presCounted: true },
];
const feed = (p: Partial<DisplayFeed>): DisplayFeed => ({ ring: 'D', mode: 'AUTO', tournament: 'T', current: cutCur, next: { gameNo: 4, label: 'NEXT ONE' }, lastResult: null, ...p });

test('category line once each; referee table averages only counted figures', () => {
  assert.equal(catLine({ event: 'POOMSAE', name: 'Poomsae', ageGroup: 'Cadet', gender: 'Male' }), 'POOMSAE · Cadet · Male');
  const c = boardCard('SOLO', 'Form 1', '', judges, false);
  assert.deepEqual([c.aa, c.ap, c.tot], ['4.95', '3.60', '8.55']);
  assert.deepEqual(c.judges.map((j) => [j.seat, j.acc, j.accOff]), [['1', '5.0', false], ['2', '4.9', false], ['3', '4.8', true]]);
});

test('auto: scoring shows the live clock with the form line; call-up shows "Get ready" and no time', () => {
  const s = buildBoardScreen(feed({}), 5000);
  assert.equal(s.scene, 'play');
  assert.equal(s.body.kind, 'live');
  if (s.body.kind !== 'live') return;
  assert.deepEqual([s.body.time, s.body.status, s.body.formLine], ['0:25', 'Scoring', 'Freestyle Poomsae · form 1/2']);
  assert.equal(s.header.category, 'POOMSAE INDIVIDUAL · Junior · Male · RECOGNIZED INDIVIDUAL');
  assert.equal(s.next, 'Next: 4 NEXT ONE');
  const call = buildBoardScreen(feed({ mode: 'CALLUP' }), 0);
  assert.ok(call.body.kind === 'live' && call.body.time === '' && call.body.status === 'Get ready');
});

test('auto: a break counts down; a released form shows its result for a while', () => {
  const brk = { ...cutCur, stage: 'ON_MAT' as const, formNo: 2, clock: clock({ state: 'BREAK', running: false, break: { kind: 'BETWEEN_FORMS', remainingMs: 30000 } }) };
  assert.equal(scene(feed({ current: brk }), 0), 'break');
  const rel = { ...brk, released: { formNo: 1, name: 'Freestyle Poomsae', agoMs: 2000, athletes: [{ corner: 'SOLO' as const, name: 'SAMPLE SOLO', average: '8.55', judges }] } };
  const s = buildBoardScreen(feed({ current: rel }), 1000);
  assert.equal(s.scene, 'formres');
  assert.ok(s.body.kind === 'formRes');
  if (s.body.kind !== 'formRes') return;
  assert.deepEqual([s.body.title, s.body.score, s.body.nextText, s.body.time], ['SAMPLE SOLO · Form 1 result · Freestyle Poomsae', '8.55', 'Next: Form 2 · Form 3', '0:29']);
  assert.equal(scene(feed({ current: rel }), 20000), 'break'); // after 15 s: back to the break
});

test('auto: the game that just ended, then the ranking; a no-show shows a message', () => {
  const last = { gameId: 'g-3', gameNo: 3, kind: 'CUTOFF' as const, agoMs: 1000, athletes: [{ corner: 'SOLO' as const, name: 'SAMPLE SOLO', final: '8.45', rank: 3 }], forms: [{ formNo: 1, name: 'Freestyle Poomsae', free: true, athletes: [{ corner: 'SOLO' as const, name: 'SAMPLE SOLO', average: '8.50', judges }] }] };
  const next = { ...cutCur, gameNo: 4, stage: 'ON_MAT' as const, clock: clock({ state: 'READY', running: false }) };
  const r = buildBoardScreen(feed({ current: next, lastResult: last }), 0);
  assert.equal(r.scene, 'result');
  assert.ok(r.body.kind === 'solo' && r.body.final === '8.45' && r.body.rank === 'Current rank: 3' && r.body.cards[0].accHead === 'TECH');
  assert.equal(r.next, 'Next: 4 SAMPLE SOLO');
  const ranking = { gameNo: 3, status: 'PROGRESS' as const, done: 3, total: 7, agoMs: 26000, rows: [{ rank: 1, name: 'A', total: '8.75', acc: '5.10', pres: '3.65', latest: false }, { rank: null, name: 'B', status: 'NO_SHOW' }] };
  const rk = buildBoardScreen(feed({ current: next, lastResult: { ...last, agoMs: 26000 }, ranking }), 0);
  assert.equal(rk.scene, 'ranking');
  assert.ok(rk.body.kind === 'ranking' && rk.body.done === '3 of 7 completed' && rk.body.rows[1].state === 'No-show');
  assert.ok(rk.body.kind === 'ranking' && rk.body.rows[0].acc === '5.10' && rk.body.rows[0].pres === '3.65' && rk.body.rows[1].acc === null);
  const out = buildBoardScreen(feed({ current: next, lastOutcome: { gameNo: 3, outcome: 'NO_SHOW', agoMs: 500, athletes: [{ corner: 'SOLO', name: 'SAMPLE SOLO' }] } }), 0);
  assert.deepEqual(out.body, { kind: 'message', title: 'SAMPLE SOLO', sub: 'No-show' });
});

test('PK: the judges boards while the form is scored; the result marks the winner', () => {
  const pk: DisplayGame = {
    ...cutCur, kind: 'PK', formCount: 1, forms: [{ formNo: 1, name: 'Taegeuk 1' }],
    athletes: [{ corner: 'RED', entryId: 2, name: 'RED ONE' }, { corner: 'BLUE', entryId: 1, name: 'BLUE ONE' }],
    scores: [{ formNo: 1, name: 'Taegeuk 1', athletes: [{ corner: 'BLUE', name: 'BLUE ONE', average: '8.55', judges }, { corner: 'RED', name: 'RED ONE', average: null, judges: judges.slice(0, 2) }] }],
  };
  const s = buildBoardScreen(feed({ current: pk }), 0);
  assert.ok(s.body.kind === 'boards');
  if (s.body.kind !== 'boards') return;
  assert.deepEqual(s.body.cards.map((c) => c.title), ['BLUE ONE', 'RED ONE']);
  const res = buildBoardScreen(feed({ mode: 'RESULT', current: pk, lastResult: { gameNo: 1, kind: 'PK', winner: 'RED', athletes: [{ corner: 'BLUE', name: 'BLUE ONE', final: '8.55' }, { corner: 'RED', name: 'RED ONE', final: '8.60' }], forms: pk.scores } }), 0);
  assert.ok(res.body.kind === 'pkResult');
  if (res.body.kind !== 'pkResult') return;
  assert.deepEqual(res.body.athletes.map((a) => [a.card.title, a.card.win, a.lose]), [['BLUE ONE', false, true], ['RED ONE', true, false]]);
});

test('nothing on the mat: idle screen with the next game', () => {
  const s = buildBoardScreen(feed({ current: null }), 0);
  assert.deepEqual([s.body.kind, s.scene, s.next], ['none', 'none', 'Next: 4 NEXT ONE']);
});
