// The "Deduction taps" table of the console and the History game detail: what each referee tapped
// and undid per deduction (GET /games/{id}/review → forms[].athletes[].judges[].taps). Same lines as
// the web portal. Pure, so it is tested without React.
import type { ReviewForm, ReviewJudge } from '../api/types';

export type TapLine =
  | { kind: 'head'; text: string }
  | { kind: 'row'; ref: string; ded: string; counted: string; taps: string; undos: string; tone: 'undone' | 'total' | 'muted' | null };

const n = (v: number | null | undefined) => (v == null ? '—' : String(v));

function judgeLines(j: ReviewJudge): TapLine[] {
  const ref = `J${j.seat}`;
  const row = (ded: string, counted: string, taps: string, undos: string, tone: 'undone' | 'total' | 'muted' | null): TapLine =>
    ({ kind: 'row', ref, ded, counted, taps, undos, tone });
  const t = j.taps;
  if (!t) return [row('Not recorded', '—', '—', '—', 'muted')];
  const out: TapLine[] = [];
  if (!t.rows.length) out.push(row('No deductions', '0', n(t.totalTaps), n(t.totalUndos), null));
  for (const r of t.rows) out.push(row(`${r.label} (−${r.value})`, n(r.counted), n(r.taps), n(r.undos), r.undos > 0 ? 'undone' : null));
  if (t.rows.length > 1) out.push(row('Total', n(t.totalCounted), n(t.totalTaps), n(t.totalUndos), 'total'));
  const notes = [t.correctedAfter ? 'Corrected after sending' : null, t.mismatch ? 'Please check' : null].filter(Boolean);
  if (notes.length) out.push(row(notes.join(' · '), '', '', '', 'muted'));
  return out;
}

export function tapLines(forms: ReviewForm[] | null | undefined): TapLine[] {
  const out: TapLine[] = [];
  for (const f of forms ?? []) {
    for (const a of f.athletes) {
      out.push({ kind: 'head', text: [`Form ${f.formNo}`, f.name, a.name].filter(Boolean).join(' · ') });
      for (const j of a.judges) out.push(...judgeLines(j));
    }
  }
  return out;
}

/** Any referee of the game has a tap record (otherwise the table is not offered). */
export const hasTaps = (forms: ReviewForm[] | null | undefined) =>
  (forms ?? []).some((f) => f.athletes.some((a) => a.judges.some((j) => !!j.taps)));
