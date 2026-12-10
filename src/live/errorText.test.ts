import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiError } from '../api/client';
import { errorText } from './errorText';
import { cornerName } from './textFn';

test('a lost connection says what the server text says; other errors keep their own message', () => {
  const t = (key: string, fallback: string) => (key === 'err_NETWORK' ? 'Tiada sambungan.' : fallback);
  assert.equal(errorText(new ApiError('OFFLINE', 'No connection to the scoring server'), t), 'Tiada sambungan.');
  assert.equal(errorText(new ApiError('OFFLINE', 'No connection to the scoring server')), 'No connection. Try again when you are online.');
  assert.equal(errorText(new ApiError('NOT_FOUND', 'Tidak dijumpai.'), t), 'Tidak dijumpai.');
  assert.equal(errorText('boom'), 'boom');
});

test('corner names: Chung, Hong, Athlete, from the server texts', () => {
  assert.deepEqual(['BLUE', 'RED', 'SOLO'].map((c) => cornerName((_k, f) => f, c)), ['Chung', 'Hong', 'Athlete']);
  assert.equal(cornerName((k) => `[${k}]`, 'RED'), '[corner_RED]');
  assert.equal(cornerName((_k, f) => f, null), '');
});
