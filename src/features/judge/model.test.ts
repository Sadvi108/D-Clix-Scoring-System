import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Sheet } from '@/api/types';
import type { JudgeLocal } from '@/live/judgeLocal';
import type { JudgeView } from '@/live/judgeView';
import { freestyleSheet } from '@/live/__fixtures__/judge';
import { makeModel } from './model';

const sheet = { sections: [{ label: 'Accuracy', max: 4, keys: [{ code: 'MAJ', label: 'Major', value: -0.3 }, { code: 'MIN', label: 'Minor', value: -0.1 }] }] } as unknown as Sheet;
const view = (ded: Record<string, number>, extra: Partial<JudgeView> = {}) =>
  ({ locked: false, chung: { corner: 'BLUE', local: { ded, items: {} }, closed: null }, ...extra }) as unknown as JudgeView;

function setup(ded: Record<string, number>, answer: boolean, extra: Partial<JudgeView> = {}) {
  const undone: string[] = [];
  const asked: { title: string; message: string; ok: string }[] = [];
  const local = { undo: (_c: unknown, _cn: unknown, code: string) => undone.push(code) } as unknown as JudgeLocal;
  const m = makeModel({
    view: view(ded, extra), sheet, local, ctx: { ring: 'A', gameId: 'g', formNo: 1, corners: ['BLUE'] },
    confirming: false, setConfirming: () => {}, onSend: () => {},
    ask: async (q) => { asked.push(q); return answer; },
  });
  return { m, undone, asked };
}

test('on-screen undo asks first and names the deduction', async () => {
  const { m, undone, asked } = setup({ MAJ: 2 }, true);
  m.askUndo('chung', 'MAJ');
  await new Promise((r) => setImmediate(r));
  assert.equal(asked[0].title, 'Undo this deduction?');
  assert.equal(asked[0].message, 'One Major (−0.3) is taken off the score of this athlete.');
  assert.equal(asked[0].ok, 'Undo');
  assert.deepEqual(undone, ['MAJ']);
});

test('cancel keeps the deduction', async () => {
  const { m, undone } = setup({ MIN: 1 }, false);
  m.askUndo('chung', 'MIN');
  await new Promise((r) => setImmediate(r));
  assert.deepEqual(undone, []);
});

test('nothing counted or locked: no question, no undo', async () => {
  const a = setup({ MIN: 0 }, true);
  a.m.askUndo('chung', 'MIN');
  const b = setup({ MIN: 1 }, true, { locked: true });
  b.m.askUndo('chung', 'MIN');
  await new Promise((r) => setImmediate(r));
  assert.equal(a.asked.length + b.asked.length, 0);
  assert.deepEqual([...a.undone, ...b.undone], []);
});

// Phases (portal Dec 2026): section 0 (deductions, Freestyle technical) while the timer runs,
// section 1 (presentation) after Stop; nothing after this judge has sent.
function phased(lock: { locked?: boolean; accLocked: boolean; presLocked: boolean }, sendState = 'ready', phase: string | null = null) {
  const calls: string[] = [];
  const local = {
    tap: (_c: unknown, _cn: unknown, code: string) => calls.push(`tap ${code}`),
    undo: (_c: unknown, _cn: unknown, code: string) => calls.push(`undo ${code}`),
    setItems: (_c: unknown, _cn: unknown, items: Record<string, number>) => calls.push(`items ${Object.keys(items).sort().join(',')}`),
  } as unknown as JudgeLocal;
  let confirming = false;
  const v = { locked: false, ...lock, sendState, phase, chung: { corner: 'SOLO', local: { ded: { FS_01: 1 }, items: {} }, closed: null } } as unknown as JudgeView;
  const m = makeModel({
    view: v, sheet: freestyleSheet, local, ctx: { ring: 'A', gameId: 'g', formNo: 1, corners: ['SOLO'] },
    confirming: false, setConfirming: (x) => { confirming = x; }, onSend: () => calls.push('send'),
  });
  return { m, calls, confirming: () => confirming };
}
const techAndPres = { T_HJ: 0.5, T_BA: 0.6, P_CR: 0.7, P_MC: 0.8, NOPE: 1 };

test('ACCURACY: deductions and technical items only', () => {
  const { m, calls } = phased({ accLocked: false, presLocked: true });
  m.tap('chung', 'FS_01');
  m.askUndo('chung', 'FS_01');
  m.setItems('chung', techAndPres);
  m.setItems('chung', { P_CR: 1 });
  assert.deepEqual(calls, ['tap FS_01', 'undo FS_01', 'items T_BA,T_HJ']);
});

test('PRESENTATION: presentation items only, no deductions', () => {
  const { m, calls } = phased({ accLocked: true, presLocked: false });
  m.tap('chung', 'FS_01');
  m.undo('chung', 'FS_01');
  m.askUndo('chung', 'FS_01');
  m.setItems('chung', techAndPres);
  m.setItems('chung', { T_HJ: 1 });
  assert.deepEqual(calls, ['items P_CR,P_MC']);
});

test('after sending: nothing at all', () => {
  const { m, calls, confirming } = phased({ locked: true, accLocked: true, presLocked: true }, 'sent');
  m.tap('chung', 'FS_01');
  m.undo('chung', 'FS_01');
  m.askUndo('chung', 'FS_01');
  m.setItems('chung', techAndPres);
  m.pressSend();
  m.confirmSend();
  assert.deepEqual(calls, []);
  assert.equal(confirming(), false);
});

test('Submit is refused while the timer runs', () => {
  const { m, calls, confirming } = phased({ accLocked: false, presLocked: true }, 'afterStop', 'ACCURACY');
  m.pressSend();
  m.confirmSend();
  assert.equal(confirming(), false);
  assert.deepEqual(calls, []);
});

test('a refusal seen while the timer runs offers no retry', () => {
  const { m, calls, confirming } = phased({ accLocked: false, presLocked: true }, 'failed', 'ACCURACY');
  m.pressSend();
  m.confirmSend();
  assert.equal(confirming(), false);
  assert.deepEqual(calls, []);
});
