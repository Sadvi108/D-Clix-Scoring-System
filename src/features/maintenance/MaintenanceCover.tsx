// Maintenance mode: covers every screen with the organiser's message while the server is in
// maintenance. The sign-in and any queued scores are kept; the cover lifts by itself when /meta
// says maintenance is over (checked every 10 s).
import { StyleSheet, View } from 'react-native';
import { useMaintenance } from '@/live';
import { palettes, space } from '@/theme/tokens';
import { Icon, Txt } from '@/ui/primitives';

export function MaintenanceCover() {
  const m = useMaintenance();
  if (!m.on) return null;
  const c = palettes.arena;
  return (
    <View style={[StyleSheet.absoluteFill, styles.cover, { backgroundColor: c.ground }]} accessibilityViewIsModal accessibilityRole="alert">
      <Icon name="clock" size={40} color={c.gold} />
      <Txt v="title" color={c.ink} style={{ textAlign: 'center' }}>Maintenance</Txt>
      <Txt v="body" color={c.ink} style={styles.text}>{m.note || 'The scoring server is under maintenance.'}</Txt>
      <Txt v="caption" color={c.inkMuted} style={styles.text}>You stay signed in, and scores on this tablet are kept. This screen closes by itself when the server is back.</Txt>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { alignItems: 'center', justifyContent: 'center', gap: space[4], padding: space[6], zIndex: 1000 },
  text: { textAlign: 'center', maxWidth: 640 },
});
