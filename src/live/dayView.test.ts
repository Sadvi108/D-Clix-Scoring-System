import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayView } from './dayView';

test('day end: open items per ring and round, medal list as text', () => {
  const v = dayView({
    date: '2026-12-05',
    rings: [{ ring: 'A', toPlay: 0, held: 0, inProgress: 0, ties: 0, seats: 2 }, { ring: 'B', toPlay: 3, held: 1, inProgress: 0, ties: 0, seats: 0 }],
    rounds: { awaiting: ['Cadet Male · Round 2'], ties: [], ongoing: [], noMedal: [] },
    medals: [{ eventType: 'POOMSAE', ageGroup: 'Cadet', gender: 'Male', category: 'RECOGNIZED', Gold: [{ name: 'ALI', team: 'KL' }], Bronze: [{ name: 'BOB' }, { name: 'CAL' }] }],
  });
  assert.deepEqual(v.checks.map((c) => [c.title, c.ok]), [['Ring A', true], ['Ring B', false], ['Rounds waiting for your confirmation', false], ['Rounds with an unsettled tie', true], ['Rounds not finished', true], ['Finished categories without medals', true]]);
  assert.equal(v.checks[0].sub, 'Games still to play: 0\nJudges still signed in: 2');
  assert.equal(v.checks[1].sub, 'Games still to play: 3\nOn hold: 1');
  assert.equal(v.summary, '2 item(s) still open.');
  assert.deepEqual(v.medals[0], { head: 'POOMSAE · Cadet · Male · RECOGNIZED', lines: ['Gold: ALI (KL)', 'Bronze: BOB', 'Bronze: CAL'] });
  assert.equal(v.shareText, 'Medal ceremony list · 2026-12-05\n\nPOOMSAE · Cadet · Male · RECOGNIZED\nGold: ALI (KL)\nBronze: BOB\nBronze: CAL');
  assert.equal(dayView({ rings: [], rounds: {}, medals: [] }).allClear, true);
});

test('day end uses the server texts', () => {
  const t = (key: string, _fallback: string, params?: Record<string, string | number>) => `[${key}${params ? ` ${Object.values(params).join(',')}` : ''}]`;
  const v = dayView({ date: 'd', rings: [{ ring: 'A', toPlay: 2, held: 1, inProgress: 0, ties: 0, seats: 0 }], rounds: { awaiting: [] }, medals: [{ eventType: 'E', Gold: [{ name: 'ALI' }] }] }, t);
  assert.deepEqual(v.checks.map((c) => c.title), ['[wl_day_ring A]', '[wl_day_awaiting]', '[wl_day_tie_rounds]', '[wl_day_ongoing]', '[wl_day_nomedal]']);
  assert.equal(v.checks[0].sub, '[wl_day_toplay 2]\n[wl_day_held 1]');
  assert.equal(v.checks[1].sub, '[wl_day_none]');
  assert.equal(v.summary, '[wl_day_open 1]');
  assert.deepEqual(v.medals[0].lines, ['[wl_medal_Gold]: ALI']);
  assert.ok(v.shareText.startsWith('[wl_med_title] · d'));
});
