// CRC-32 of pieces that lie one after the other, from those of the pieces: what a gzip answer has to end with.
const times = (m: Uint32Array, v: number) => { let s = 0; for (let i = 0; v; v >>>= 1, i++) if (v & 1) s ^= m[i]; return s >>> 0; };
const square = (m: Uint32Array) => m.map(v => times(m, v));
/** What 2 ** k zero bytes do to a sum. */
const zeros: Uint32Array[] = [];
function after(k: number): Uint32Array {
  if (!zeros.length) { const bit = Uint32Array.from({ length: 32 }, (_, i) => i ? 1 << (i - 1) : 0xedb88320); zeros.push(square(square(square(bit)))); }
  while (zeros.length <= k) zeros.push(square(zeros.at(-1)!)); return zeros[k];
}
/** The sum of a followed by b, which is `bytes` long. */
export function joined(a: number, b: number, bytes: number): number { let s = a; for (let k = 0, n = bytes; n > 0; k++, n = Math.floor(n / 2)) if (n % 2) s = times(after(k), s); return (s ^ b) >>> 0; }
