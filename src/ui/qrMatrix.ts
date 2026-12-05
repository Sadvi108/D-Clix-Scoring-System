// QR code modules for a text (qrcode-generator, the library the portal uses for the TV link).
import makeQr from 'qrcode-generator';

export function qrMatrix(value: string): boolean[][] {
  const qr = makeQr(0, 'M');
  qr.addData(value);
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
}
