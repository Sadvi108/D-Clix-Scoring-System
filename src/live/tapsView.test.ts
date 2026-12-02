import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ReviewForm } from '../api/types';
import { hasTaps, tapLines } from './tapsView';

const judge = (seat: number, taps: unknown) => ({ seat, parts: [], penalty: '0', total: '8.0', counted: true, excluded: null, revision: 1, offline: false, receivedAt: '', taps }) as never;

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
  assert.deepEqual(l.slice(1).map((x) => x.kind === 'row' ? [x.ref, x.ded, x.counted, x.taps, x.undos, x.tone] : [x.kind, x.text]), [
    ['J1', 'Major (−0.3)', '1', '2', '1', 'undone'],
    ['J1', 'Minor (−0.1)', '2', '2', '0', null],
    ['J1', 'Total', '3', '4', '1', 'total'],
    ['J1', 'Please check', '', '', '', 'muted'],
    ['J2', 'No deductions', '0', '0', '0', null],
    ['J3', 'Not recorded', '—', '—', '—', 'muted'],
  ]);
  assert.equal(hasTaps(forms), true);
  assert.equal(hasTaps([{ ...forms[0], athletes: [{ ...forms[0].athletes[0], judges: [judge(1, null)] }] }]), false);
});
