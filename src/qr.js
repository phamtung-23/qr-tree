import qrcode from 'qrcode-generator';

const encoder = new TextEncoder();

// The library only keeps the low byte of each char by default; encode as UTF-8
// so Vietnamese text and emoji survive the round trip.
qrcode.stringToBytes = (s) => Array.from(encoder.encode(s));

export const utf8Length = (s) => encoder.encode(s).length;

export function createQrMatrix(text, ecLevel = 'M') {
  const qr = qrcode(0, ecLevel);
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount();
  const cells = new Uint8Array(size * size);
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) cells[r * size + c] = qr.isDark(r, c) ? 1 : 0;
  }
  return { size, cells, isDark: (r, c) => cells[r * size + c] === 1 };
}
