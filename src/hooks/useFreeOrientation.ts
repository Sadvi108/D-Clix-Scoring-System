import * as ScreenOrientation from 'expo-screen-orientation';
import { useEffect } from 'react';
import { useDeviceSettings, type OrientationPref } from '@/device/settings';

const LOCK: Record<Exclude<OrientationPref, 'auto'>, ScreenOrientation.OrientationLock> = {
  landscape: ScreenOrientation.OrientationLock.LANDSCAPE,
  portrait: ScreenOrientation.OrientationLock.PORTRAIT_UP,
};

/** Turn the screen the way this device is set (landscape by default); `force` wins, e.g. PK scoring. */
export function applyOrientation(pref: OrientationPref) {
  (pref === 'auto' ? ScreenOrientation.unlockAsync() : ScreenOrientation.lockAsync(LOCK[pref])).catch(() => {});
}

/** Every screen follows the device's screen direction; a screen may force one (PK scoring is landscape). */
export function useFreeOrientation(force?: OrientationPref | null) {
  const pref = useDeviceSettings().orientation;
  const want = force ?? pref;
  useEffect(() => { applyOrientation(want); }, [want]);
}
