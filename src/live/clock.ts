// The form clock shown on the judge and operator screens, moved forward from the last full ring
// state (the server sends elapsed time; the tablet only counts between polls). The form timer
// counts up from 0 until the operator stops it (portal Dec 2026).
import type { Clock } from '../api/types';
import { fill, type TextFn } from './textFn';

export interface ClockView { text: string; running: boolean; over: boolean; label: string; limit: string;
  /** True only while a break is counting down (label text may be translated, so test this instead). */
  isBreak: boolean }

/** m:ss, whole seconds rounded up; never negative. Used for the break countdown. */
export function fmt(ms: number | null): string {
  if (ms == null) return '--:--';
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** m:ss of the whole seconds already passed (a count-up shows 0:00 until the first second is full). */
export function fmtUp(ms: number | null | undefined): string {
  const s = ms == null || !Number.isFinite(ms) ? 0 : Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const EN: Record<string, string> = { READY: 'Ready', RUNNING: 'Running', PAUSED: 'Paused', STOPPED: 'Stopped' };

/** @param sincePlain milliseconds since the state carrying this clock arrived. */
export function clockView(c: Clock | null | undefined, sincePlain: number, t: TextFn = fill): ClockView {
  const sinceMs = Math.max(0, sincePlain);
  if (!c) return { text: '--:--', running: false, over: false, label: '', limit: '', isBreak: false };
  const onBreak = c.state === 'BREAK' || (c.break?.remainingMs != null && c.state !== 'RUNNING' && c.state !== 'PAUSED' && c.state !== 'STOPPED');
  if (onBreak) {
    const rem = c.break?.remainingMs == null ? null : c.break.remainingMs - sinceMs;
    return { text: fmt(rem), running: true, over: false, label: t(c.break?.kind === 'BETWEEN_GAMES' ? 'wl_break_games' : 'wl_break', 'Break'), limit: '', isBreak: true };
  }
  const elapsed = (c.elapsedMs ?? 0) + (c.running ? sinceMs : 0);
  const base = t(`wl_clk_${c.state}`, EN[c.state] ?? '');
  // Red once whole seconds pass the planned time plus the allowance (portal: no planned time needed).
  const over = c.overAfterSec != null && Math.floor(elapsed / 1000) > c.overAfterSec;
  if (c.plannedSec == null) {
    return { text: fmtUp(elapsed), running: c.running, over, label: `${base} (${t('wl_count_up', 'count up')})`, limit: '', isBreak: false };
  }
  const limit = t('wl_clk_form', 'Form time {t}', { t: fmtUp(c.plannedSec * 1000) })
    + (c.allowanceSec ? ` · ${t('wl_clk_allow', '+{a} s allowance', { a: c.allowanceSec })}` : '');
  return { text: fmtUp(elapsed), running: c.running, over, label: over && c.state === 'RUNNING' ? t('wl_time_up', 'Time up') : base, limit, isBreak: false };
}
