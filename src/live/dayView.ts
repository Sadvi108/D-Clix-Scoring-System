// Chief · Day end (portal Dec 2026, GET /day/report): a checklist per ring (games to play, held, in progress,
// ties, referees still signed in) and per round list, plus the medal ceremony list as plain text to share.
import type { DayMedal, DayReport } from '../api/types';
import { fill, type TextFn } from './textFn';

export interface DayCheck { ok: boolean; title: string; sub: string }
export interface DayMedalGroup { head: string; lines: string[] }
export interface DayView { summary: string; allClear: boolean; checks: DayCheck[]; medals: DayMedalGroup[]; shareText: string }

const join = (xs: (string | null | undefined)[]) => xs.filter(Boolean).join(' · ');

export function medalLines(m: DayMedal, t: TextFn = fill): string[] {
  const out: string[] = [];
  (['Gold', 'Silver', 'Bronze'] as const).forEach((k) => (m[k] ?? []).forEach((a) => out.push(`${t(`wl_medal_${k}`, k)}: ${a.name}${a.team ? ` (${a.team})` : ''}`)));
  return out;
}

export function dayView(d: DayReport, t: TextFn = fill): DayView {
  const checks: DayCheck[] = (d.rings ?? []).map((g) => {
    const open = g.toPlay + g.held + g.inProgress + g.ties;
    const sub = [t('wl_day_toplay', 'Games still to play: {n}', { n: g.toPlay })];
    if (g.held) sub.push(t('wl_day_held', 'On hold: {n}', { n: g.held }));
    if (g.inProgress) sub.push(t('wl_day_prog', 'In progress: {n}', { n: g.inProgress }));
    if (g.ties) sub.push(t('wl_day_ties', 'Ties not settled: {n}', { n: g.ties }));
    if (g.seats) sub.push(t('wl_day_seats', 'Judges still signed in: {n}', { n: g.seats }));
    return { ok: open === 0, title: t('wl_day_ring', 'Ring {ring}', { ring: g.ring }), sub: sub.join('\n') };
  });
  const r = d.rounds ?? {};
  ([['awaiting', t('wl_day_awaiting', 'Rounds waiting for your confirmation')], ['ties', t('wl_day_tie_rounds', 'Rounds with an unsettled tie')], ['ongoing', t('wl_day_ongoing', 'Rounds not finished')], ['noMedal', t('wl_day_nomedal', 'Finished categories without medals')]] as const)
    .forEach(([k, title]) => {
      const list = r[k] ?? [];
      checks.push({ ok: list.length === 0, title, sub: list.length ? list.join('\n') : t('wl_day_none', 'None') });
    });
  const open = checks.filter((c) => !c.ok).length;
  const medals = (d.medals ?? []).map((m) => ({ head: join([m.eventType, m.ageGroup, m.gender, m.category]), lines: medalLines(m, t) }));
  const shareText = [`${t('wl_med_title', 'Medal ceremony list')}${d.date ? ` · ${d.date}` : ''}`, ...medals.flatMap((m) => ['', m.head, ...m.lines])].join('\n');
  return { summary: open ? t('wl_day_open', '{n} item(s) still open.', { n: open }) : t('wl_day_ok', 'All clear: the day can be closed.'), allClear: open === 0, checks, medals, shareText };
}
