// Per-device PK layout: which corner sits on the left of this screen.
// Default is Chung (blue) left, Hong (red) right; a judge or display on the other side of the mat
// can swap so Hong is on the left. Saved on the device. Scores stay attached to the athlete, never
// to the screen position.
import type { Side } from '@/core/types';
import { getDeviceSettings, updateDeviceSettings, useDeviceSettings } from '@/device/settings';

export function toggleSides() {
  updateDeviceSettings({ pkSwap: !getDeviceSettings().pkSwap });
}

/** [left side, right side, swapped] for this device. */
export function usePkSides(): { left: Side; right: Side; swapped: boolean } {
  const s = useDeviceSettings().pkSwap;
  return s ? { left: 'hong', right: 'chung', swapped: true } : { left: 'chung', right: 'hong', swapped: false };
}
