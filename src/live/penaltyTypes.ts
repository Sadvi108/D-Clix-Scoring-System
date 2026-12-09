// The penalty / warning types of the "More actions" sheet as big buttons (portal Dec 2026, ops_dialogs.js
// drawTypeButtons). Pure, so it is tested without React.
import type { PenaltyType } from '../api/types';
import { fill, type TextFn } from './textFn';

export interface PenaltyButton {
  code: string;
  label: string;
  /** Types that only the chief may apply are dimmed for an operator. */
  disabled: boolean;
  /** A reason must be written for this type. */
  requireReason: boolean;
}

/** Below this window width the buttons stack in one column. */
export const PEN_ONE_COLUMN_BELOW = 520;
export const PEN_BUTTON_MIN_HEIGHT = 56;
export const penaltyColumns = (windowWidth: number) => (windowWidth < PEN_ONE_COLUMN_BELOW ? 1 : 2);

export function penaltyButtons(types: PenaltyType[], chief: boolean, t: TextFn = fill): PenaltyButton[] {
  return types.map((x) => {
    const disabled = !chief && x.appliedBy === 'CHIEF';
    const base = `${x.label} −${x.value}`;
    return {
      code: x.code,
      label: (disabled ? t('wl_pen_chief_only', '{label} (RIC only)', { label: base }) : base) + (x.requireReason ? ' *' : ''),
      disabled,
      requireReason: x.requireReason,
    };
  });
}

/** The type the sheet starts on: the first one the user may apply. */
export const firstEnabled = (bs: PenaltyButton[]) => bs.find((b) => !b.disabled)?.code ?? null;

/** What the reason box says: a type that needs a reason says so. */
export const penaltyReasonLabel = (b: Pick<PenaltyButton, 'requireReason'> | null | undefined, t: TextFn = fill) =>
  b?.requireReason ? t('wl_pen_reason_needed', 'A reason is required for this penalty: write it here') : t('reason', 'Reason');
