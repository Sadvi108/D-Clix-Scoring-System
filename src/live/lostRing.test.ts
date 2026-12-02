import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Profile } from '../api/types';
import { lostRing } from './lostRing';

const p = (x: Partial<Profile>): Profile => ({ officialId: 1, name: 'REF 1', role: 'JUDGE', tournament: { id: 1, name: 'T' }, ring: null, date: '2026-12-02', seat: null, ...x }) as Profile;

test('the server still has the official on a ring: carry on', () => {
  assert.deepEqual(lostRing('2026-12-02', p({ role: 'OPERATOR', ring: 'A' })), { kind: 'resume' });
  assert.deepEqual(lostRing('2026-12-02', p({ ring: 'A', seat: 2 })), { kind: 'resume' });
});

test('a judge without a seat, or no ring: choose a ring, saying why', () => {
  assert.deepEqual(lostRing('2026-12-01', p({})), { kind: 'choose', message: 'A new competition day (2026-12-02). Please choose your ring again.' });
  assert.deepEqual(lostRing('2026-12-02', p({})), { kind: 'choose', message: 'Your ring or seat was released. Please choose again.' });
  assert.deepEqual(lostRing('2026-12-02', p({ ring: 'A', seat: null })), { kind: 'choose', message: 'Your ring or seat was released. Please choose again.' });
  assert.deepEqual(lostRing(undefined, p({})), { kind: 'choose', message: 'Your ring or seat was released. Please choose again.' });
});
