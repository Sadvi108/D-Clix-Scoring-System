import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ReviewForm } from '../api/types';
import { hasTaps, scoreLine, tapLines } from './tapsView';

const judge = (seat: number, taps: unknown, extra: object = {}) => ({ seat, parts: [], penalty: '0', total: '8.0', counted: true, excluded: null, revision: 1, offline: false, receivedAt: '', taps, ...extra }) as never;

const forms: ReviewForm[] = [{
  formNo: 1, name: 'Taegeuk 1',
  athletes: [{
    corner: 'BLUE', name: 'SAMPLE BLUE', status: 'OK', attempt: 1, penalties: [], provisional: null,
    judges: [
      judge(1, { rows: [{ label: 'Major', value: 0.3, counted: 1, taps: 2, undos: 1 }, { label: 'Minor', value: 0.1, counted: 2, taps: 2, undos: 0 }], totalCounted: 3, totalTaps: 4, totalUndos: 1, mismatch: true }),
      judge(2, { rows: [], totalCounted: 0, totalTaps: 0, totalUndos: 0 }),
      judge(3, null),
    ],
  }],
}];

test('tap lines: a heading per form and athlete, one line per deduction, a total, notes, not recorded', () => {
  const l = tapLines(forms);
  assert.deepEqual(l[0], { kind: 'head', text: 'Form 1 · Taegeuk 1 · SAMPLE BLUE' });
  assert.deepEqual(l.slice(1).map((x) => x.kind === 'row' ? [x.ref, x.ded, x.counted, x.taps, x.undos, x.tone] : x.kind === 'score' ? [x.kind, x.ref, x.text] : [x.kind, x.text]), [
    ['score', 'J1', 'Total 8.0'],
    ['J1', 'Major (−0.3)', '1', '2', '1', 'undone'],
    ['J1', 'Minor (−0.1)', '2', '2', '0', null],
    ['J1', 'Total', '3', '4', '1', 'total'],
    ['J1', 'Tapped minus undone is not the counted number: please check', '', '', '', 'muted'],
    ['score', 'J2', 'Total 8.0'],
    ['J2', 'No deductions', '0', '0', '0', null],
    ['score', 'J3', 'Total 8.0'],
    ['J3', 'Not recorded', '—', '—', '—', 'muted'],
  ]);
  assert.equal(hasTaps(forms), true);
  assert.equal(hasTaps([{ ...forms[0], athletes: [{ ...forms[0].athletes[0], judges: [judge(1, null)] }] }]), true); // the score line alone is worth showing
  assert.equal(hasTaps([{ ...forms[0], athletes: [{ ...forms[0].athletes[0], judges: [] }] }]), false);
});

test('score line: parts by name, total, and HIGH / LOW when the total was not counted; free forms say Technical', () => {
  const parts = [{ code: 'ACCURACY', value: '3.8' }, { code: 'PRESENTATION', value: '5.6' }];
  const line = (j: ReturnType<typeof judge>, free?: boolean) => scoreLine(j, free);
  assert.deepEqual(line(judge(1, null, { parts, total: '9.4' })), { kind: 'score', ref: 'J1', text: 'Accuracy 3.8 · Presentation 5.6 · Total 9.4' });
  assert.equal((line(judge(2, null, { parts, total: '9.4', counted: false, excluded: 'HIGH' })) as { text: string }).text, 'Accuracy 3.8 · Presentation 5.6 · Total 9.4 (HIGH)');
  assert.equal((line(judge(2, null, { parts, total: '9.4', counted: false, excluded: 'LOW' })) as { text: string }).text.endsWith('(LOW)'), true);
  assert.equal((line(judge(3, null, { parts, total: '9.4' }), true) as { text: string }).text.startsWith('Technical 3.8 · '), true);
  assert.equal((line(judge(4, null, { parts: [], total: '0.0' })) as { text: string }).text, 'Total 0.0');
});
