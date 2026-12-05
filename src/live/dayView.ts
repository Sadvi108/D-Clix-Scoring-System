// Chief · Day end (portal Dec 2026, GET /day/report): a checklist per ring (games to play, held, in progress,
// ties, referees still signed in) and per round list, plus the medal ceremony list as plain text to share.
import type { DayMedal, DayReport } from '../api/types';

export interface DayCheck { ok: boolean; title: string; sub: string }
export interface DayMedalGroup { head: string; lines: string[] }
export interface DayView { summary: string; allClear: boolean; checks: DayCheck[]; medals: DayMedalGroup[]; shareText: string }

const join = (xs: (string | null | undefined)[]) => xs.filter(Boolean).join(' · ');

export function medalLines(m: DayMedal): string[] {
  const out: string[] = [];
  (['Gold', 'Silver', 'Bronze'] as const).forEach((k) => (m[k] ?? []).forEach((a) => out.push(`${k}: ${a.name}${a.team ? ` (${a.team})` : ''}`)));
  return out;
}

export function dayView(d: DayReport): DayView {
  const checks: DayCheck[] = (d.rings ?? []).map((g) => {
    const open = g.toPlay + g.held + g.inProgress + g.ties;
    const sub = [`Games still to play: ${g.toPlay}`];
    if (g.held) sub.push(`On hold: ${g.held}`);
    if (g.inProgress) sub.push(`In progress: ${g.inProgress}`);
    if (g.ties) sub.push(`Ties not settled: ${g.ties}`);
    if (g.seats) sub.push(`Referees still signed in: ${g.seats}`);
    return { ok: open === 0, title: `Ring ${g.ring}`, sub: sub.join('\n') };
  });
  const r = d.rounds ?? {};
  ([['awaiting', 'Rounds waiting for your confirmation'], ['ties', 'Rounds with an unsettled tie'], ['ongoing', 'Rounds not finished'], ['noMedal', 'Finished categories without medals']] as const)
    .forEach(([k, title]) => {
      const list = r[k] ?? [];
      checks.push({ ok: list.length === 0, title, sub: list.length ? list.join('\n') : 'None' });
    });
  const open = checks.filter((c) => !c.ok).length;
  const medals = (d.medals ?? []).map((m) => ({ head: join([m.eventType, m.ageGroup, m.gender, m.category]), lines: medalLines(m) }));
  const shareText = [`Medal ceremony list${d.date ? ` · ${d.date}` : ''}`, ...medals.flatMap((m) => ['', m.head, ...m.lines])].join('\n');
  return { summary: open ? `${open} item(s) still open.` : 'All clear: the day can be closed.', allClear: open === 0, checks, medals, shareText };
}
