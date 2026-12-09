import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Clock } from '../api/types';
import { clockView, fmt, fmtUp } from './clock';

const clk = (o: Partial<Clock>): Clock => ({ state: 'RUNNING', running: true, remainingMs: null, elapsedMs: 0, ...o });
const keys = (key: string, _fallback: string, params?: Record<string, string | number>) => `[${key}${params ? ':' + JSON.stringify(params) : ''}]`;

test('fmt rounds up to whole seconds', () => {
  assert.equal(fmt(0), '0:00');
  assert.equal(fmt(59001), '1:00');
  assert.equal(fmt(61000), '1:01');
  assert.equal(fmt(-5000), '0:00');
  assert.equal(fmt(null), '--:--');
});

test('fmtUp shows whole seconds passed and never goes negative', () => {
  assert.equal(fmtUp(65400), '1:05');
  assert.equal(fmtUp(999), '0:00');
  assert.equal(fmtUp(-5000), '0:00');
  assert.equal(fmtUp(null), '0:00');
  assert.equal(fmtUp(undefined), '0:00');
});

test('no clock shows dashes', () => {
  assert.deepEqual(clockView(null, 0), { text: '--:--', running: false, over: false, label: '', limit: '', isBreak: false });
});

test('count-up moves with the time since the state arrived while running', () => {
  const v = clockView(clk({ elapsedMs: 30000, plannedSec: 60, allowanceSec: 10, overAfterSec: 70 }), 2500);
  assert.deepEqual(v, { text: '0:32', running: true, over: false, label: 'Running', limit: 'Form time 1:00 · +10 s allowance', isBreak: false });
});

test('a paused or stopped clock does not move', () => {
  assert.equal(clockView(clk({ state: 'PAUSED', running: false, elapsedMs: 30000, plannedSec: 60 }), 9000).text, '0:30');
  assert.equal(clockView(clk({ state: 'STOPPED', running: false, elapsedMs: 30000, plannedSec: 60 }), 9000).text, '0:30');
});

test('the count-up floors whole seconds', () => {
  assert.equal(clockView(clk({ state: 'STOPPED', running: false, elapsedMs: 65400, plannedSec: 60 }), 0).text, '1:05');
});

test('over only when whole seconds pass overAfterSec', () => {
  const at = (ms: number) => clockView(clk({ elapsedMs: ms, plannedSec: 60, allowanceSec: 10, overAfterSec: 70 }), 0);
  assert.equal(at(70000).over, false);
  assert.equal(at(70999).over, false);
  assert.equal(at(71000).over, true);
  assert.equal(clockView(clk({ elapsedMs: 999000, plannedSec: 60 }), 0).over, false);
});

test('Time up label only while running and over', () => {
  const c = { elapsedMs: 71000, plannedSec: 60, allowanceSec: 10, overAfterSec: 70 };
  assert.equal(clockView(clk(c), 0).label, 'Time up');
  const stopped = clockView(clk({ ...c, state: 'STOPPED', running: false }), 0);
  assert.equal(stopped.label, 'Stopped');
  assert.equal(stopped.over, true);
});

test('limit shows the form time, with the allowance when there is one', () => {
  assert.equal(clockView(clk({ plannedSec: 90 }), 0).limit, 'Form time 1:30');
  assert.equal(clockView(clk({ plannedSec: 90, allowanceSec: 0 }), 0).limit, 'Form time 1:30');
  assert.equal(clockView(clk({ plannedSec: 90, allowanceSec: 10 }), 0).limit, 'Form time 1:30 · +10 s allowance');
});

test('without planned time the label says count up and there is no limit', () => {
  const v = clockView(clk({ elapsedMs: 10000 }), 5000);
  assert.deepEqual(v, { text: '0:15', running: true, over: false, label: 'Running (count up)', limit: '', isBreak: false });
});

test('state labels in English, and nothing for an unknown state', () => {
  assert.equal(clockView(clk({ state: 'READY', running: false, plannedSec: 60 }), 0).label, 'Ready');
  assert.equal(clockView(clk({ state: 'PAUSED', running: false, plannedSec: 60 }), 0).label, 'Paused');
  assert.equal(clockView(clk({ state: 'DONE', running: false, plannedSec: 60 }), 0).label, '');
});

test('texts come from the text function by key', () => {
  const v = clockView(clk({ plannedSec: 60, allowanceSec: 5, elapsedMs: 70000, overAfterSec: 65 }), 0, keys);
  assert.equal(v.label, '[wl_time_up]');
  assert.equal(v.limit, '[wl_clk_form:{"t":"1:00"}] · [wl_clk_allow:{"a":5}]');
  assert.equal(clockView(clk({ state: 'PAUSED', running: false, plannedSec: 60 }), 0, keys).label, '[wl_clk_PAUSED]');
  assert.equal(clockView(clk({}), 0, keys).label, '[wl_clk_RUNNING] ([wl_count_up])');
});

test('a break counts down its own time', () => {
  const v = clockView({ state: 'BREAK', running: false, remainingMs: null, elapsedMs: 0, break: { kind: 'BETWEEN_FORMS', remainingMs: 30000 } }, 10000);
  assert.deepEqual(v, { text: '0:20', running: true, over: false, label: 'Break', limit: '', isBreak: true });
  const g = clockView({ state: 'BREAK', running: false, remainingMs: null, elapsedMs: 0, break: { kind: 'BETWEEN_GAMES', remainingMs: 30000 } }, 0, keys);
  assert.equal(g.label, '[wl_break_games]');
});

test('a clock without elapsedMs does not show NaN', () => {
  assert.equal(clockView({ state: 'READY', running: false, remainingMs: null } as Clock, 0).text, '0:00');
  assert.equal(fmtUp(NaN), '0:00');
});

test('negative time since the state arrived is treated as zero', () => {
  assert.equal(clockView(clk({ elapsedMs: 30000, plannedSec: 60 }), -5000).text, '0:30');
});
