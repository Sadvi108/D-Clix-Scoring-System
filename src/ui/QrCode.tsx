// A QR code drawn with plain Views (no native module): the matrix comes from qrcode-generator, the same
// library the portal uses for the TV link.
import { memo, useMemo } from 'react';
import { View } from 'react-native';
import { qrMatrix } from './qrMatrix';

export const QrCode = memo(function QrCode({ value, size = 176 }: { value: string; size?: number }) {
  const m = useMemo(() => qrMatrix(value), [value]);
  const quiet = 4;
  const cell = Math.max(1, Math.floor(size / (m.length + quiet * 2)));
  return (
    <View accessibilityRole="image" accessibilityLabel="QR code of the TV address" style={{ backgroundColor: '#fff', padding: cell * quiet }}>
      {m.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {row.map((on, c) => <View key={c} style={{ width: cell, height: cell, backgroundColor: on ? '#000' : '#fff' }} />)}
        </View>
      ))}
    </View>
  );
});
