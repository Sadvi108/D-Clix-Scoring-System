// Which athletes the judge still scores, and which attempt (portal Dec 2026, screens/judge.js):
// an athlete is closed when out of the current form or already sent by this judge; a restart,
// re-perform or rematch gives a new performanceId, so the taps of the earlier attempt are not reused.
import type { Corner, Current } from '../api/types';

export const attemptKey = (cur: Current) => cur.athletes.map((a) => a.performanceId ?? '').join('.').replace(/^\.+$/, '');

export function closedFor(cur: Current, corner: Corner): 'SENT' | 'OUT' | null {
  const a = cur.athletes.find((x) => x.corner === corner);
  if (a?.out) return 'OUT';
  return cur.my?.sentCorners?.includes(corner) ? 'SENT' : null;
}

export function openCorners(cur: Current): Corner[] {
  const open = cur.athletes.filter((a) => !closedFor(cur, a.corner)).map((a) => a.corner);
  return open.length ? open : cur.athletes.map((a) => a.corner);
}
