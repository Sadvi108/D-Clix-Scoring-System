import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PenaltyType } from '../api/types';
import { firstEnabled, penaltyButtons, penaltyColumns, penaltyReasonLabel } from './penaltyTypes';

const types: PenaltyType[] = [
  { code: 'WARN', label: 'Warning', value: '0.0', appliedBy: 'OPERATOR', requireReason: false, max: null },
  { code: 'GAMJEOM', label: 'Gam-jeom', value: '0.3', appliedBy: 'OPERATOR', requireReason: true, max: null },
  { code: 'TIME', label: 'Time', value: '0.3', appliedBy: 'CHIEF', requireReason: false, max: 1 },
];

test('buttons: label with value, * when a reason is required, chief-only types dimmed for an operator', () => {
  const op = penaltyButtons(types, false);
  assert.deepEqual(op.map((b) => [b.label, b.disabled]), [['Warning −0.0', false], ['Gam-jeom −0.3 *', false], ['Time −0.3 (RIC only)', true]]);
  assert.deepEqual(penaltyButtons(types, true).map((b) => b.disabled), [false, false, false]);
  assert.equal(firstEnabled(op), 'WARN');
  assert.equal(firstEnabled(penaltyButtons([types[2]], false)), null);
});

test('reason label follows the selected type; one column under 520 dp', () => {
  const [w, g] = penaltyButtons(types, true);
  assert.equal(penaltyReasonLabel(g), 'A reason is required for this penalty: write it here');
  assert.equal(penaltyReasonLabel(w), 'Reason');
  assert.equal(penaltyReasonLabel(null), 'Reason');
  assert.deepEqual([penaltyColumns(519), penaltyColumns(520), penaltyColumns(1024)], [1, 2, 2]);
});
