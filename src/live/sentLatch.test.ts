import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Current, Profile, RingState } from '../api/types';
import { pkCurrent, ringState } from './__fixtures__/judge';
import type { OutboxEvent, OutboxJob } from './outbox';
import { createSentLatch } from './sentLatch';
import { createStore } from './store';

const cur: Current = {
  ...pkCurrent,
  athletes: pkCurrent.athletes.map((a, n) => ({ ...a, performanceId: 11 + n * 10 })),
};
const job = (p: Partial<OutboxJob> = {}): OutboxJob => ({ id: 'j', ring: 'A', gameId: 'g-101', formNo: 1, scores: [], clientTime: '', tries: 1, officialId: 7, attempt: '11.21', ...p });
const sent = (j: OutboxJob): OutboxEvent => ({ kind: 'sent', job: j, receipt: {} as never });

function setup(c: Current | null = cur) {
  const ring = createStore<{ state: RingState | null }>({ state: ringState(c) });
  const notice = createStore<{ last: OutboxEvent | null; at: number }>({ last: null, at: 0 });
  const session = createStore<{ profile: Pick<Profile, 'officialId' | 'ring'> | null }>({ profile: { officialId: 7, ring: 'A' } });
  const latch = createSentLatch({ ring, notice, session });
  const has = (x: Current = cur, officialId = 7, r = 'A') => latch.store.get().keys.has(latch.keyFor(officialId, r, x));
  return { ring, notice, session, latch, has };
}

test('a stale state with my.sent false after a sent event stays latched', () => {
  const s = setup();
  s.notice.set({ last: sent(job()), at: 2 });
  assert.equal(s.has(), true);
  s.ring.set({ state: ringState({ ...cur, my: { sent: false } }) });
  assert.equal(s.has(), true);
});

test('my.sent from the server latches too', () => {
  const s = setup();
  s.ring.set({ state: ringState({ ...cur, my: { sent: true } }) });
  assert.equal(s.has(), true);
});

test('back on the mat with the clock ready, for the same key, unlatches', () => {
  const s = setup();
  s.notice.set({ last: sent(job()), at: 2 });
  // On the mat but the clock not ready: not enough to tell it was restarted.
  s.ring.set({ state: ringState({ ...cur, stage: 'ON_MAT', scoringOpen: false, my: { sent: false } }) });
  assert.equal(s.has(), true);
  s.ring.set({ state: ringState({ ...cur, stage: 'ON_MAT', scoringOpen: false, my: { sent: false }, clock: { state: 'READY', running: false, remainingMs: null, elapsedMs: 0 } }) });
  assert.equal(s.has(), false);
});

test('an event for another official, game or form does not latch', () => {
  for (const p of [{ officialId: 8 }, { gameId: 'g-99' }, { formNo: 2 }, { ring: 'B' }]) {
    const s = setup();
    s.notice.set({ last: sent(job(p)), at: 2 });
    assert.deepEqual([...s.latch.store.get().keys], [], JSON.stringify(p));
  }
  const r = setup();
  r.notice.set({ last: { kind: 'rejected', job: job(), code: 'X', message: 'no' }, at: 2 });
  assert.equal(r.has(), false);
});

test('a new performanceId gives a new key', () => {
  const s = setup();
  s.notice.set({ last: sent(job()), at: 2 });
  const restarted: Current = { ...cur, athletes: cur.athletes.map((a) => ({ ...a, performanceId: (a.performanceId ?? 0) + 1 })) };
  assert.notEqual(s.latch.keyFor(7, 'A', restarted), s.latch.keyFor(7, 'A', cur));
  s.ring.set({ state: ringState(restarted) });
  assert.equal(s.has(restarted), false);
  assert.equal(s.has(cur), true);
});

test('a job saved before attempts were stored matches the current attempt', () => {
  const s = setup();
  s.notice.set({ last: sent(job({ attempt: undefined })), at: 2 });
  assert.equal(s.has(), true);
});

test('cleared when the official or the ring changes', () => {
  const s = setup();
  s.notice.set({ last: sent(job()), at: 2 });
  s.session.set({ profile: { officialId: 8, ring: 'A' } });
  assert.deepEqual([...s.latch.store.get().keys], []);
  s.session.set({ profile: { officialId: 8, ring: 'A' } });
  s.ring.set({ state: ringState({ ...cur, my: { sent: true } }) });
  assert.equal(s.has(cur, 8), true);
  s.session.set({ profile: { officialId: 8, ring: 'B' } });
  assert.deepEqual([...s.latch.store.get().keys], []);
});
