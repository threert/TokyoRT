/** One gzip member around a piece of the archive. The first two trailer
 * bytes close a DEFLATE stream cut at a full flush. Both readers use the
 * same CRC and decoded length, whether unpacking at fetch or from disk. */
export const BEFORE = Uint8Array.from([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 255]);
export function after(crc: number, bytes: number) {
  const b = new Uint8Array(10), v = new DataView(b.buffer);
  b[0] = 3;
  v.setUint32(2, crc, true);
  v.setUint32(6, bytes % 2 ** 32, true);
  return b;
}
