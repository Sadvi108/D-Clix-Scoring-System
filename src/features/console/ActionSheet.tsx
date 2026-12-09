// Confirmation dialog for console actions: text, an optional (or required) reason, OK and Cancel
// (or a second answer such as No).
import { useState } from 'react';
import { Keyboard, StyleSheet, TextInput, View } from 'react-native';
import { texts, useTexts } from '@/live';
import { useTheme } from '@/theme/ThemeContext';
import { radius, space } from '@/theme/tokens';
import { Button, Txt } from '@/ui/primitives';
import { CenterSheet } from '@/ui/sheet';

export function ActionSheet({ title, text, reason, reasonRequired, initialReason, okLabel, noLabel, danger, busy, onConfirm, onNo, onClose }: {
  title: string;
  text?: string;
  /** Shows the reason box with this label as its title text. */
  reason?: string;
  reasonRequired?: boolean;
  /** Reason text to start with (e.g. what was typed before Back). */
  initialReason?: string;
  okLabel?: string;
  /** Second button label; Cancel when left out. */
  noLabel?: string;
  danger?: boolean;
  /** An action is running: OK waits. */
  busy?: boolean;
  onConfirm: (reason: string) => void;
  /** Second button, with the reason typed so far; `onClose` when left out. */
  onNo?: (reason: string) => void;
  /** Closed (X, back button, or a tap beside the card), with the reason typed so far. */
  onClose: (reason: string) => void;
}) {
  useTexts();
  const t = texts.t;
  const { c } = useTheme();
  const [value, setValue] = useState(initialReason ?? '');
  const showReason = reason != null || !!reasonRequired;
  const can = !busy && (!reasonRequired || value.trim().length > 0);
  const close = () => onClose(value.trim());
  const placeholder = t('reason', 'Reason') + (reasonRequired ? ' *' : '');
  return (
    // A required reason is not lost to a stray tap beside the card: that only hides the keyboard.
    <CenterSheet title={title} onClose={close} onScrim={reasonRequired ? () => Keyboard.dismiss() : undefined}>
      {text ? <Txt v="body" color="inkMuted">{text}</Txt> : null}
      {showReason ? (
        <>
          {reason ? <Txt v="overline" color="inkMuted">{reason}</Txt> : null}
          <TextInput
            testID="action-reason"
            value={value}
            onChangeText={setValue}
            placeholder={placeholder}
            placeholderTextColor={c.inkMuted}
            multiline
            numberOfLines={2}
            accessibilityLabel={placeholder}
            style={[styles.input, { borderColor: c.controlBorder, backgroundColor: c.surfaceRaised, color: c.ink }]}
          />
        </>
      ) : null}
      <View style={styles.actions}>
        <Button label={noLabel ?? t('cancel', 'Cancel')} variant="secondary" onPress={() => (onNo ? onNo(value.trim()) : close())} />
        <Button label={okLabel ?? t('wl_ok', 'OK')} variant={danger ? 'danger' : 'primary'} disabled={!can} onPress={() => onConfirm(value.trim())} />
      </View>
    </CenterSheet>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 72, borderRadius: radius.md, borderWidth: 1.5, padding: space[3], fontSize: 16, textAlignVertical: 'top' },
  actions: { flexDirection: 'row', gap: space[3], justifyContent: 'flex-end' },
});
