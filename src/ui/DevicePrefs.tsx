// Per-device display choices shown in the menus: language, screen direction (landscape by default) and the PK colour sides.
import { Pressable, StyleSheet, View } from 'react-native';
import { updateDeviceSettings, useDeviceSettings, type OrientationPref } from '@/device/settings';
import { toggleSides, usePkSides } from '@/features/judge/sideLayout';
import { texts, useTexts } from '@/live';
import { useTheme } from '@/theme/ThemeContext';
import { radius, space } from '@/theme/tokens';
import { Button, Txt } from './primitives';

// App-only labels: the portal has no screen direction, so these keys are not on the server yet (English shows until added).
const CHOICES: { v: OrientationPref; key: string; label: string }[] = [
  { v: 'landscape', key: 'orient_landscape', label: 'Landscape' },
  { v: 'portrait', key: 'orient_portrait', label: 'Portrait' },
  { v: 'auto', key: 'mode_AUTO', label: 'Auto' },
];

/** Landscape · Portrait · Auto (turns with the device). PK scoring stays landscape. */
export function OrientationPicker() {
  const { c } = useTheme();
  useTexts();
  const cur = useDeviceSettings().orientation;
  return (
    <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={texts.t('screen_direction', 'Screen direction')}>
      {CHOICES.map((o) => {
        const on = o.v === cur;
        return (
          <Pressable key={o.v} onPress={() => updateDeviceSettings({ orientation: o.v })} accessibilityRole="radio" accessibilityState={{ checked: on }}
            style={[styles.chip, { borderColor: on ? c.gold : c.controlBorder, backgroundColor: on ? c.gold : 'transparent' }]}>
            <Txt v="label" color={on ? c.onGold : 'ink'} style={{ fontSize: 14 }}>{texts.t(o.key, o.label)}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The languages the server offers (as on the portal's globe menu). Hidden with fewer than two. */
export function LanguagePicker() {
  const { c } = useTheme();
  const tx = useTexts();
  if (tx.languages.length < 2) return null;
  return (
    <View style={styles.chips} accessibilityRole="radiogroup" accessibilityLabel={texts.t('wl_lang', 'Language')}>
      {tx.languages.map((l) => {
        const on = l.code === tx.lang;
        return (
          <Pressable key={l.code} onPress={() => void texts.setLang(l.code)} accessibilityRole="radio" accessibilityState={{ checked: on }}
            style={[styles.chip, { borderColor: on ? c.gold : c.controlBorder, backgroundColor: on ? c.gold : 'transparent' }]}>
            <Txt v="label" color={on ? c.onGold : 'ink'} style={{ fontSize: 14 }}>{l.native}</Txt>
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
  const tx = useTexts();
  return (
    <View style={[styles.box, { backgroundColor: c.surface, borderColor: c.hairline }]}>
      {tx.languages.length >= 2 ? (
        <View style={[styles.line, { borderBottomWidth: 1, borderBottomColor: c.hairline, paddingBottom: space[3] }]}>
          <View style={{ flex: 1, minWidth: 180 }}>
            <Txt v="label">{texts.t('language', 'Language')}</Txt>
          </View>
          <LanguagePicker />
        </View>
      ) : null}
      <View style={styles.line}>
        <View style={{ flex: 1, minWidth: 180 }}>
          <Txt v="label">{texts.t('screen_direction', 'Screen direction')}</Txt>
          <Txt v="caption" color="inkMuted">{texts.t('screen_direction_sub', 'Landscape by default. PK scoring is always landscape.')}</Txt>
        </View>
        <OrientationPicker />
      </View>
      <View style={[styles.line, { borderTopWidth: 1, borderTopColor: c.hairline, paddingTop: space[3] }]}>
        <View style={{ flex: 1, minWidth: 180 }}>
          <Txt v="label">{texts.t('swap_short', 'Swap sides')}</Txt>
          <Txt v="caption" color="inkMuted">{texts.t('swap_sides_sub', 'Which colour is on the left of this screen.')}</Txt>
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
