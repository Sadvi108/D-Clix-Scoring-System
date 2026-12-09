// The "Deduction taps" table of the console and the History game detail: what each referee tapped
// and undid per deduction (GET /games/{id}/review → forms[].athletes[].judges[].taps). Same lines as
// the web portal. Pure, so it is tested without React.
import type { ReviewForm, ReviewJudge } from '../api/types';
import { fill, type TextFn } from './textFn';

export type TapLine =
  | { kind: 'head'; text: string }
  /** What the referee sent: the parts and the total ("HIGH" / "LOW" when the total was not counted). */
  | { kind: 'score'; ref: string; text: string }
  | { kind: 'row'; ref: string; ded: string; counted: string; taps: string; undos: string; tone: 'undone' | 'total' | 'muted' | null };

const n = (v: number | null | undefined) => (v == null ? '—' : String(v));

function judgeLines(j: ReviewJudge, tx: TextFn): TapLine[] {
  const ref = `J${j.seat}`;
  const row = (ded: string, counted: string, taps: string, undos: string, tone: 'undone' | 'total' | 'muted' | null): TapLine =>
    ({ kind: 'row', ref, ded, counted, taps, undos, tone });
  const t = j.taps;
  if (!t) return [row(tx('wl_taps_nr', 'Not recorded'), '—', '—', '—', 'muted')];
  const out: TapLine[] = [];
  if (!t.rows.length) out.push(row(tx('wl_taps_none', 'No deductions'), '0', n(t.totalTaps), n(t.totalUndos), null));
  for (const r of t.rows) out.push(row(`${r.label} (−${r.value})`, n(r.counted), n(r.taps), n(r.undos), r.undos > 0 ? 'undone' : null));
  if (t.rows.length > 1) out.push(row(tx('wl_taps_total', 'Total'), n(t.totalCounted), n(t.totalTaps), n(t.totalUndos), 'total'));
  const notes = [t.correctedAfter ? tx('wl_taps_corr', 'The score was changed after these taps') : null, t.mismatch ? tx('wl_taps_check', 'Tapped minus undone is not the counted number: please check') : null].filter(Boolean);
  if (notes.length) out.push(row(notes.join(' · '), '', '', '', 'muted'));
  return out;
}

/** One referee's sent figures as a line, e.g. "Accuracy 3.8 · Presentation 5.6 · Total 9.4 (HIGH)". */
export function scoreLine(j: ReviewJudge, free: boolean | undefined, t: TextFn = fill): TapLine {
  const parts = (j.parts ?? []).map((x) => `${x.code === 'ACCURACY' ? (free ? t('wl_tech_full', 'Technical') : t('wl_acc_full', 'Accuracy')) : t('wl_pres_full', 'Presentation')} ${x.value}`);
  const total = `${t('wl_total_full', 'Total')} ${j.total}${j.counted ? '' : ` (${j.excluded === 'HIGH' ? t('wl_high', 'HIGH') : t('wl_low', 'LOW')})`}`;
  return { kind: 'score', ref: `J${j.seat}`, text: [...parts, total].join(' · ') };
}

export function tapLines(forms: ReviewForm[] | null | undefined, t: TextFn = fill): TapLine[] {
  const out: TapLine[] = [];
  for (const f of forms ?? []) {
    for (const a of f.athletes) {
      out.push({ kind: 'head', text: [t('wl_form_n', 'Form {n}', { n: f.formNo }), f.name, a.name].filter(Boolean).join(' · ') });
      for (const j of a.judges) out.push(scoreLine(j, f.free, t), ...judgeLines(j, t));
    }
  }
  return out;
}

/** Some referee of the game has sent figures (the score line is shown even when no taps were recorded). */
export const hasTaps = (forms: ReviewForm[] | null | undefined) =>
  (forms ?? []).some((f) => f.athletes.some((a) => a.judges.length > 0));
