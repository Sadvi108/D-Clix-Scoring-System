// The judge screens' single input: the view (what to show) plus the actions (what the judge can do).
// Built by useJudgeLive in the app, and from fixtures by the dev preview.
import type { Corner, Sheet, SheetItem, SheetKey } from '@/api/types';
import type { JudgeLocal, LocalCtx } from '@/live/judgeLocal';
import type { JudgeView, Side } from '@/live/judgeView';
import type { Local } from '@/live/sheetCalc';
import { fill, type TextFn } from '@/live/textFn';
import type { GridRow } from '@/ui/scoreGrid';

export interface JudgeModel {
  view: JudgeView;
  sheet: Sheet | null;
  confirming: boolean;
  tap(side: Side, code: string): void;
  undo(side: Side, code: string): void;
  /** On-screen undo: asks first (an accidental tap must not take a deduction off), then undoes one. */
  askUndo(side: Side, code: string): void;
  /** Item values in points (0.1 = one tenth). */
  setItems(side: Side, items: Record<string, number>): void;
  pressSend(): void;
  confirmSend(): void;
  cancelSend(): void;
}

export function makeModel(o: {
  view: JudgeView;
  sheet: Sheet | null;
  local: JudgeLocal;
  ctx: LocalCtx | null;
  confirming: boolean;
  setConfirming: (v: boolean) => void;
  onSend: () => void;
  /** Yes/no question; without it the undo happens at once (tests). */
  ask?: (q: { title: string; message: string; ok: string; cancel: string; destructive: boolean }) => Promise<boolean>;
  /** Server text for a key, else the English fallback with `{name}` filled. */
  t?: TextFn;
  /** The model of the latest render: the answer may come after the game changed (e.g. locked). */
  latest?: () => JudgeModel;
}): JudgeModel {
  const corner = (sd: Side): Corner | null => o.view[sd]?.corner ?? null;
  // Section 0 (deductions, Freestyle technical) opens while the timer runs, section 1 (presentation)
  // after Stop; nothing once sent (portal Dec 2026, judgeLocked / secBlocked). The screens disable
  // the controls too, but a grid or the USB keypad may still call in after the view changed.
  const shut = (sec: 0 | 1) => o.view.locked || (sec === 0 ? !!o.view.accLocked : !!o.view.presLocked);
  const act = (sd: Side, sec: 0 | 1, fn: (c: LocalCtx, cn: Corner) => void) => {
    const cn = corner(sd);
    if (!o.ctx || !cn || shut(sec) || o.view[sd]?.closed) return;
    fn(o.ctx, cn);
  };
  const codesOf = (sec: 0 | 1) => (o.sheet?.sections[sec]?.items ?? []).map((it) => it.code);
  // The server takes a send only after Stop (phase PRESENTATION).
  const canSend = () => (o.view.sendState === 'ready' || o.view.sendState === 'failed') && o.view.phase !== 'ACCURACY';
  const t = o.t ?? fill;
  const undo = (sd: Side, code: string) => act(sd, 0, (c, cn) => o.local.undo(c, cn, code));
  const askUndo = (sd: Side, code: string) => {
    const s = o.view[sd];
    if (!s || shut(0) || s.closed || !((s.local.ded[code] ?? 0) > 0)) return; // nothing counted: nothing to ask
    if (!o.ask) { undo(sd, code); return; }
    const k = o.sheet?.sections[0]?.keys.find((x) => x.code === code);
    const label = k?.label ?? code;
    const v = k ? `−${Math.abs(k.value).toFixed(1)}` : '';
    void o.ask({
      title: t('wl_undo_ded_q', 'Undo this deduction?'),
      message: t('wl_undo_ded_text', 'One {label} ({v}) is taken off the score of this athlete.', { label, v }),
      ok: t('wl_undo_ded_ok', 'Undo'),
      cancel: t('cancel', 'Cancel'),
      destructive: true,
    }).then((yes) => { if (yes) (o.latest?.() ?? model).undo(sd, code); });
  };
  const model: JudgeModel = {
    view: o.view,
    sheet: o.sheet,
    confirming: o.confirming,
    tap: (sd, code) => act(sd, 0, (c, cn) => o.local.tap(c, cn, code)),
    undo,
    askUndo,
    // A grid may hold both sections (Freestyle): keep the values of the open section only.
    setItems: (sd, items) => {
      const open = ([0, 1] as const).filter((sec) => !shut(sec));
      const codes = new Set(open.flatMap(codesOf));
      const keep = Object.fromEntries(Object.entries(items).filter(([k]) => codes.has(k)));
      if (!open.length || Object.keys(keep).length === 0) return;
      act(sd, open[0], (c, cn) => o.local.setItems(c, cn, keep));
    },
    pressSend: () => { if (canSend()) o.setConfirming(true); },
    confirmSend: () => { o.setConfirming(false); if (canSend()) o.onSend(); },
    cancelSend: () => o.setConfirming(false),
  };
  return model;
}

export const toTenths = (v: number | undefined | null) => (v == null ? null : Math.round(v * 10));
export const fromTenths = (vals: Record<string, number>) =>
  Object.fromEntries(Object.entries(vals).map(([k, t]) => [k, t / 10]));

/** Number-grid rows (tenths) for some sheet items and the judge's current values. */
export function gridRows(items: SheetItem[], L: Local): GridRow[] {
  return items.map((it) => ({
    key: it.code,
    label: it.label,
    sub: it.hint,
    min: Math.round(it.min * 10),
    max: Math.round(it.max * 10),
    step: Math.max(1, Math.round(it.step * 10)),
    value: toTenths(L.items[it.code]),
  }));
}

/** USB keypad "undo": remove one minor deduction, else one major. */
export function keypadUndo(L: Local, keys: { major?: SheetKey; minor?: SheetKey }): string | null {
  for (const k of [keys.minor, keys.major]) if (k && (L.ded[k.code] ?? 0) > 0) return k.code;
  return null;
}

export function receiptTime(iso: string | null) {
  if (!iso) return null;
  const d = new Date(iso);
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
}
