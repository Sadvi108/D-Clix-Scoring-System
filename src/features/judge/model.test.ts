import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Sheet } from '@/api/types';
import type { JudgeLocal } from '@/live/judgeLocal';
import type { JudgeView } from '@/live/judgeView';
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
