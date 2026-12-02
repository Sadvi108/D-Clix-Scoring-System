import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMaintenance } from './maintenance';

function setup(replies: ({ maintenance: boolean; maintenanceNote?: string | null } | Error)[]) {
  let tick: (() => void) | null = null;
  let over = 0;
  const m = createMaintenance({
    meta: async () => { const r = replies.shift(); if (!r || r instanceof Error) throw r ?? new Error('none'); return r; },
    every: (fn) => { tick = fn; return 1; },
    stop: () => { tick = null; },
    onOver: () => { over++; },
  });
  const flush = () => new Promise((r) => setTimeout(r, 0));
  return { m, tick: async () => { tick?.(); await flush(); }, ticking: () => tick !== null, over: () => over, flush };
}

test('a MAINTENANCE reply turns it on with the note; /meta every 10 s turns it off', async () => {
  const s = setup([{ maintenance: true, maintenanceNote: 'Back at 14:00' }, new Error('net'), { maintenance: false }]);
  s.m.enter('Server update');
  assert.deepEqual(s.m.store.get(), { on: true, note: 'Server update' });
  assert.equal(s.ticking(), true);
  await s.tick();
  assert.deepEqual(s.m.store.get(), { on: true, note: 'Back at 14:00' });
  await s.tick(); // network error: stays on
  assert.equal(s.m.store.get().on, true);
  await s.tick();
  assert.deepEqual(s.m.store.get(), { on: false, note: null });
  assert.equal(s.ticking(), false);
  assert.equal(s.over(), 1);
});

test('check() at start-up turns it on when the server is in maintenance; entering twice keeps one timer', async () => {
  const s = setup([{ maintenance: true, maintenanceNote: null }]);
  await s.m.check();
  assert.deepEqual(s.m.store.get(), { on: true, note: null });
  s.m.enter('again');
  assert.equal(s.m.store.get().note, 'again');
  const off = setup([{ maintenance: false }]);
  await off.m.check();
  assert.equal(off.m.store.get().on, false);
  assert.equal(off.ticking(), false);
});
