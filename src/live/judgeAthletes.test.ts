import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Current } from '../api/types';
import { attemptKey, closedFor, openCorners } from './judgeAthletes';

const cur = (p: Partial<Current>): Current => ({
  gameId: 'g-1', gameNo: 1, method: 'APP', kind: 'PK', stage: 'SCORING_OPEN', scoringOpen: true, formNo: 1, forms: [], clock: null,
  athletes: [{ corner: 'BLUE', entryId: 1, name: 'B', performanceId: 11 }, { corner: 'RED', entryId: 2, name: 'R', performanceId: 21 }], ...p,
});

test('attempt key changes with a new performance (restart, re-perform, rematch)', () => {
  assert.equal(attemptKey(cur({})), '11.21');
  assert.equal(attemptKey(cur({ athletes: [{ corner: 'BLUE', entryId: 1, name: 'B', performanceId: 12 }, { corner: 'RED', entryId: 2, name: 'R', performanceId: 21 }] })), '12.21');
  assert.equal(attemptKey(cur({ athletes: [{ corner: 'SOLO', entryId: 1, name: 'S' }] })), '');
});

test('an athlete is closed when out of the form or already sent by this judge; only open corners are scored', () => {
  const c = cur({ athletes: [{ corner: 'BLUE', entryId: 1, name: 'B', out: true }, { corner: 'RED', entryId: 2, name: 'R' }] });
  assert.equal(closedFor(c, 'BLUE'), 'OUT');
  assert.equal(closedFor(c, 'RED'), null);
  assert.deepEqual(openCorners(c), ['RED']);
  const s = cur({ my: { sent: false, sentCorners: ['RED'] } });
  assert.equal(closedFor(s, 'RED'), 'SENT');
  assert.deepEqual(openCorners(s), ['BLUE']);
  // Nobody open (should not happen): fall back to every athlete, like the portal.
  assert.deepEqual(openCorners(cur({ my: { sent: false, sentCorners: ['BLUE', 'RED'] } })), ['BLUE', 'RED']);
});
