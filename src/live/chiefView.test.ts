import assert from 'node:assert/strict';
import { test } from 'node:test';
import { historyDetail, historyList, overview, results, roundsList } from './__fixtures__/chief';
import type { HistoryGame } from '../api/types';
import { CAT_COLORS } from './queueView';
import { athleteFigure, auditLines, canUndoOutcome, gameReason, gameTag, historyRow, outcomeTag, overviewCards, resultsView, roundsView, winnerName } from './chiefView';

test('ring cards: state, game line, progress, people', () => {
  const [a, d, e] = overviewCards(overview, 'D');
  assert.deepEqual([a.tone, a.state, a.game, a.detail], ['ok', 'Scoring', '5 · SAMPLE ATHLETE A', 'Cut-off · Form 1 · sent 1/3']);
  assert.deepEqual([a.pct, a.done, a.left, a.operator, a.judgesOnline, a.judgesSignedIn, a.tie, a.mine], [31, 4, 9, 'online', 2, 3, false, false]);
  assert.deepEqual([d.tone, d.state, d.detail, d.operator, d.tie, d.mine], ['warn', 'Paused', 'Head to head · Quarter Final · Form 1 · sent 0/?', 'offline', true, true]);
  assert.deepEqual([e.tone, e.state, e.game, e.operator, e.pct], ['idle', 'Idle', null, 'none', 0]);
});

test('ring card: stopped clock wins over stage; other stages by name', () => {
  const r = overview.rings[0];
  const stopped = overviewCards({ ...overview, rings: [{ ...r, current: { ...r.current!, clock: { ...r.current!.clock!, state: 'STOPPED' } } }] }, null)[0];
  assert.deepEqual([stopped.tone, stopped.state], ['bad', 'Stopped']);
  const sent = overviewCards({ ...overview, rings: [{ ...r, current: { ...r.current!, stage: 'JUDGES_SENT', clock: null } }] }, null)[0];
  assert.deepEqual([sent.tone, sent.state], ['idle', 'Judges sent']);
});

test('history rows and outcome tags', () => {
  const [pk, ns, st] = historyList.games.map((g) => historyRow(g));
  assert.deepEqual([pk.no, pk.title, pk.sub, pk.winner, pk.tag.label, pk.tag.tone], ['12', 'SAMPLE BLUE vs SAMPLE RED', 'Head to head · Semi Final', 'SAMPLE BLUE', 'Released', 'ok']);
  assert.deepEqual([ns.tag.label, ns.tag.tone, ns.winner], ['No-show', 'bad', null]);
  assert.equal(st.sub, 'Cut-off · stopped');
  assert.deepEqual([st.tag.label, st.tag.tone], ['Released (game was stopped)', 'warn']);
  assert.deepEqual(outcomeTag('DISQUALIFIED'), { label: 'Disqualified', tone: 'bad' });
  assert.deepEqual(outcomeTag('SOMETHING'), { label: 'SOMETHING', tone: 'idle' });
});

test('audit lines: action words, winner and reason', () => {
  const lines = auditLines(historyDetail.audit);
  assert.deepEqual(lines.map((l) => l.text), ['game start', 'declare BLUE · Scores agree']);
});

test('rounds list: PK categories and cut-off rounds', () => {
  const v = roundsView(roundsList);
  assert.equal(v.pk[0].title, 'POOMSAE PAIR · Cadet · Mixed · MIXED PAIR');
  assert.deepEqual(v.pk[0].games.map((g) => [g.title, g.sub]), [['Quarter Final · Game 1', 'SAMPLE BLUE vs SAMPLE RED'], ['Quarter Final · Game 2', 'Winner: X · Y']]);
  assert.deepEqual(v.rounds.map((r) => [r.title, r.sub, r.pct, r.decided]), [
    ['RECOGNIZED INDIVIDUAL WANITA · FINAL', 'POOMSAE INDIVIDUAL · Cadet (13 tahun – 14 tahun) · Female · 2/6 scored', 33, false],
    ['Individual Male · R1', 'Poomsae · Senior · Male · 24/24 scored · Top 8 qualify (cut line)', 100, true],
  ]);
  assert.equal(v.empty, false);
  assert.equal(roundsView({ date: 'd', rounds: [], pk: [] }).empty, true);
});

test('results table: tags, cut, confirm button and footer', () => {
  const v = resultsView(results, 'CHIEF');
  assert.equal(v.title, 'Individual Male · R1');
  assert.equal(v.cut, 'Top 2 qualify (cut line)');
  assert.equal(v.partLabel, 'ACC');
  assert.deepEqual(v.rows.map((r) => [r.rank, r.tag?.label ?? null, r.bold]), [['1', 'Scored', true], ['2', 'Scored', true], ['—', 'Not scored yet', false], ['—', 'No-show', false]]);
  assert.equal(v.rows[1].tie, true);
  assert.deepEqual([v.showConfirm, v.canConfirm, v.footer?.text], [true, false, 'Some athletes have not been scored yet.']);
  assert.equal(resultsView(results, 'OPERATOR').showConfirm, false);
  assert.equal(resultsView({ ...results, tieAtCut: true }, 'CHIEF').footer?.tone, 'bad');
  const done = resultsView({ ...results, confirmed: true, rows: results.rows.map((r, i) => ({ ...r, qualified: i < 2 })) }, 'CHIEF');
  assert.deepEqual([done.showConfirm, done.footer?.tone, done.rows[0].tag?.label, done.rows[2].tag?.label], [false, 'ok', 'Qualified', 'Not qualified']);
  assert.deepEqual([resultsView({ ...results, qualifyCount: null }, 'CHIEF').cut, resultsView({ ...results, free: true }, 'CHIEF').partLabel], ['This round has no qualify count. Set it in Rounds and Format.', 'TECH']);
});

test('winner: when the feed lists two athletes in the winning corner, the one ranked 1 wins', () => {
  // UAT 28 Nov, Ring E final: the server joined both semi-final athletes into the red corner.
  const g: HistoryGame = {
    gameId: 'g-6', gameNo: 6, kind: 'PK', outcome: 'RELEASED', winner: 'RED', label: 'A vs B vs C',
    athletes: [
      { corner: 'BLUE', entryId: 1, name: 'SAMPLE BLUE', team: 'T', result: { total: '9.5667', rank: 2 } },
      { corner: 'RED', entryId: 2, name: 'SEMI LOSER', team: 'T', result: { total: '9.3000', rank: 2 } },
      { corner: 'RED', entryId: 3, name: 'SEMI WINNER', team: 'T', result: { total: '9.7000', rank: 1 } },
    ],
  };
  assert.equal(winnerName(g), 'SEMI WINNER');
});

test('results: rematch line, settle tie (chief, tied, no rematch pending), flights', () => {
  const rr = {
    ...results, byFlight: true, qualifyCount: 4, canRematch: true, forms: [{ formNo: 1, name: 'Taegeuk 1' }],
    rows: [
      { ...results.rows[0], tie: true, rank: 1, flightNo: 1, rematch: { pending: false, total: '7.300', allJudgeTotal: '7.280' } },
      { ...results.rows[1], tie: true, rank: 1, flightNo: 2, rematch: { pending: true, total: null, allJudgeTotal: null } },
      { ...results.rows[2], flightNo: 1 },
    ],
  };
  const v = resultsView(rr, 'CHIEF');
  assert.deepEqual(v.rows.map((r) => [r.name, r.rematch, r.canSettle]), [
    ['FIRST · Flight 1', 'Rematch 7.300 · all judges 7.280', true],
    ['SECOND · Flight 2', 'Rematch not finished', false],
    ['THIRD · Flight 1', null, false],
  ]);
  assert.equal(v.cut, '4 qualify: the best of each flight');
  assert.equal(resultsView(rr, 'OPERATOR').rows[0].canSettle, false);
  assert.equal(resultsView(results, 'CHIEF').cut, 'Top 2 qualify (cut line)');
});

test('portal Dec 2026: rounds grouped by state with medals; medal tags; history category, reason and undo', () => {
  const base = roundsList.rounds[0];
  const v = roundsView({ date: 'd', rounds: [
    { ...base, roundId: 1, state: 'COMPLETED', medals: [{ medal: 'Gold', name: 'ALI' }, { medal: 'Silver', name: 'BOB' }] },
    { ...base, roundId: 2, state: 'AWAITING' },
    { ...base, roundId: 3 },
  ] });
  assert.deepEqual(v.groups.map((g) => [g.title, g.rounds.map((r) => r.roundId)]), [['Waiting for the RIC to confirm', [2]], ['Ongoing', [3]], ['Completed', [1]]]);
  assert.equal(v.groups[2].rounds[0].medals, 'Gold: ALI  ·  Silver: BOB');
  const rr = resultsView({ ...results, qualifyCount: null, isLast: true, rows: results.rows.map((r, i) => ({ ...r, medal: i === 0 ? 'Gold' : null })) }, 'CHIEF');
  assert.deepEqual([rr.cut, rr.rows[0].tag?.label, rr.canForms], ['', 'Gold', true]);
  const g = { ...historyList.games[1], cat: { name: 'X', ageGroup: 'Cadet', gender: 'Male' }, reason: 'Injured' };
  const h = historyRow(g);
  assert.ok(h.sub.startsWith('X · Cadet · Male · '));
  assert.equal(h.reason, 'Reason: Injured');
  assert.ok(CAT_COLORS.includes(h.color ?? ''));
  assert.equal(canUndoOutcome({ ...g, kind: 'CUTOFF', outcome: 'NO_SHOW' }, 'CHIEF'), true);
  assert.equal(canUndoOutcome({ ...g, kind: 'CUTOFF', outcome: 'NO_SHOW' }, 'OPERATOR'), false);
  assert.equal(canUndoOutcome({ ...g, kind: 'PK', outcome: 'WITHDRAWN' }, 'CHIEF'), false);
});

test('results tags: stopped is a warning, a ranked scored row says Scored', () => {
  const base = results.rows[0];
  const row = (p: Partial<typeof base>) => resultsView({ ...results, rows: [{ ...base, medal: null, qualified: null, ...p }] }, 'CHIEF').rows[0].tag;
  assert.deepEqual(row({ status: 'STOPPED' }), { label: 'Stopped (not finished)', tone: 'warn' });
  assert.deepEqual(row({ status: 'OK', scored: true, rank: 3 }), { label: 'Scored', tone: 'ok' });
  assert.deepEqual(row({ status: 'OK', scored: false, rank: null }), { label: 'Not scored yet', tone: 'warn' });
});

test('stopped game: warning tag, reason in the sub line and the detail, no score for athletes without a result', () => {
  const g: HistoryGame = { ...historyList.games[2], outcome: 'RELEASED', stopped: true, stopReason: 'Mat flooded', stopNoScore: true, reason: null };
  assert.deepEqual(gameTag(g), { label: 'Released (game was stopped)', tone: 'warn' });
  assert.deepEqual(gameTag({ ...g, stopped: false }), { label: 'Released', tone: 'ok' });
  assert.deepEqual(gameTag({ ...g, outcome: 'NO_SHOW' }), { label: 'No-show', tone: 'bad' });
  assert.equal(historyRow(g).sub, 'Cut-off · stopped: Mat flooded');
  assert.equal(gameReason(g), 'Game was stopped: Mat flooded. The stopped athlete has no score or rank.');
  assert.equal(gameReason({ ...g, stopReason: null, stopNoScore: false }), 'Game was stopped.');
  assert.equal(gameReason({ ...g, reason: 'Injured' }), 'Reason: Injured');
  assert.equal(gameReason({ ...g, stopped: false }), null);
  const a = { corner: 'SOLO' as const, entryId: 1, name: 'A' };
  assert.deepEqual(athleteFigure(g, a), { total: '—', rank: 'No score (game stopped)' });
  assert.deepEqual(athleteFigure(g, { ...a, result: { total: '8.50', rank: 2 } }), { total: '8.50', rank: 'Rank 2' });
  assert.deepEqual(athleteFigure({ ...g, stopped: false }, a), { total: '—', rank: null });
});

test('results: a PK category with games still to play says how many', () => {
  const v = roundsView({ ...roundsList, pk: [{ ...roundsList.pk![0], toPlay: 3 }] });
  assert.equal(v.pk[0].title, 'POOMSAE PAIR · Cadet · Mixed · MIXED PAIR · 3 games to play');
});

test('results: no games-to-play text when none are left', () => {
  assert.equal(roundsView({ ...roundsList, pk: [{ ...roundsList.pk![0], toPlay: 0 }] }).pk[0].title, 'POOMSAE PAIR · Cadet · Mixed · MIXED PAIR');
});
