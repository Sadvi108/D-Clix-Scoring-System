// Per-device display choices shown in the menus: screen direction (landscape by default) and the PK colour sides.
import { Pressable, StyleSheet, View } from 'react-native';
import { updateDeviceSettings, useDeviceSettings, type OrientationPref } from '@/device/settings';
import { toggleSides, usePkSides } from '@/features/judge/sideLayout';
import { texts, useTexts } from '@/live';
import { useTheme } from '@/theme/ThemeContext';
import { radius, space } from '@/theme/tokens';
import { Button, Txt } from './primitives';

const CHOICES: { v: OrientationPref; label: string }[] = [
  { v: 'landscape', label: 'Landscape' },
  { v: 'portrait', label: 'Portrait' },
  { v: 'auto', label: 'Auto' },
];

/** Landscape · Portrait · Auto (turns with the device). PK scoring stays landscape. */
export function OrientationPicker() {
  const { c } = useTheme();
  useTexts();
  const cur = useDeviceSettings().orientation;
  return (
    <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Screen direction">
      {CHOICES.map((o) => {
        const on = o.v === cur;
        return (
          <Pressable key={o.v} onPress={() => updateDeviceSettings({ orientation: o.v })} accessibilityRole="radio" accessibilityState={{ checked: on }}
            style={[styles.chip, { borderColor: on ? c.gold : c.controlBorder, backgroundColor: on ? c.gold : 'transparent' }]}>
            <Txt v="label" color={on ? c.onGold : 'ink'} style={{ fontSize: 14 }}>{o.v === 'auto' ? texts.t('mode_AUTO', 'Auto') : o.label}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

/** PK: which colour is on the left of this screen. Default blue (Chung) left, red (Hong) right. */
export function SidesButton({ compact }: { compact?: boolean }) {
  const { swapped } = usePkSides();
  useTexts();
  return (
    <Button icon="swap" variant="secondary" label={compact ? undefined : swapped ? texts.t('hong_left', 'Hong left · Chung right') : texts.t('chung_left', 'Chung left · Hong right')}
      accessibilityLabel={texts.t('swap_corners', 'Swap Chung and Hong sides')} onPress={toggleSides} />
  );
}

/** A titled block with both choices, for menus and settings screens. */
export function DevicePrefs() {
  const { c } = useTheme();
  useTexts();
  return (
    <View style={[styles.box, { backgroundColor: c.surface, borderColor: c.hairline }]}>
      <View style={styles.line}>
        <View style={{ flex: 1, minWidth: 180 }}>
          <Txt v="label">Screen direction</Txt>
          <Txt v="caption" color="inkMuted">Landscape by default. PK scoring is always landscape.</Txt>
        </View>
        <OrientationPicker />
      </View>
      <View style={[styles.line, { borderTopWidth: 1, borderTopColor: c.hairline, paddingTop: space[3] }]}>
        <View style={{ flex: 1, minWidth: 180 }}>
          <Txt v="label">{texts.t('swap_short', 'Swap sides')}</Txt>
          <Txt v="caption" color="inkMuted">Which colour is on the left of this screen.</Txt>
        </View>
        <SidesButton />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderWidth: 1, borderRadius: radius.md, padding: space[4], gap: space[3] },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[3], flexWrap: 'wrap' },
  chips: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  chip: { minHeight: 40, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, justifyContent: 'center' },
});
