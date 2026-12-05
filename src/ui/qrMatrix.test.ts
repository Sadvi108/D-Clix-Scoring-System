import assert from 'node:assert/strict';
import { test } from 'node:test';
import { qrMatrix } from './qrMatrix';

test('QR matrix: square, with the three finder patterns', () => {
  const m = qrMatrix('https://www.maclubsystem.com/tv/AB12');
  const n = m.length;
  assert.ok(n >= 21 && (n - 17) % 4 === 0);
  assert.ok(m.every((r) => r.length === n));
  for (const [r, c] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
    assert.equal(m[r][c], true);
    assert.equal(m[r + 1][c + 1], false);
    assert.equal(m[r + 3][c + 3], true);
  }
});
