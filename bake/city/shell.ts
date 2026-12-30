// What rays meet, packed.
import type { MeshData } from "@threert/three/virtual";
import { FACADE, HABITS, SIGN } from "../layers.ts";
import { decode, glazed } from "../wall-code.ts";

/** Triangles for rays, packed: the vertices are places in a box in 16 bits, a colour and a light, and the normals are
 *  those of the triangles. `min` and `size` are the box; indices have 16 bits as long as they fit. */
export type Shell = { bytes: Uint8Array; vertices: number; indices: number; min: number[]; size: number[] };
const VERTEX = 10;
/** Whether lamps are on behind a pane (the shader of glass has the same rule), from what `seated` in build.ts has packed. */
const litUp = (paint: Uint8Array, i: number) => { const h = HABITS[paint[i + 3] >> 4]; return h === "lit" || h === "dine" || (h !== "empty" && h !== "dark" && h !== "stacked" && h !== "shut" && paint[i + 1] / 255 > 0.62 && (paint[i + 3] & 15) < 12); };
export function shell(m: MeshData, mean: number[][]): Shell {
  const P = m.position, n = P.length / 3, min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < n * 3; i++) { min[i % 3] = Math.min(min[i % 3], P[i]); max[i % 3] = Math.max(max[i % 3], P[i]); }
  if (!n) return { bytes: new Uint8Array(0), vertices: 0, indices: 0, min: [0, 0, 0], size: [1, 1, 1] };
  const round = (v: number) => Math.round(v * 1000) / 1000, lo = min.map(v => round(v - 0.0005)), size = max.map((v, k) => round(Math.max(v - lo[k], 0.01) + 0.001));
  const at = new Uint32Array(n), place = new Uint16Array(n * 3), tint = new Uint32Array(n);
  const ids = new Uint32Array(2 ** Math.ceil(Math.log2(n * 1.5))), mask = ids.length - 1;
  const coord = (i: number, k: number) => Math.min(65535, Math.max(0, Math.round((P[i * 3 + k] - lo[k]) / size[k] * 65535)));
  let count = 0;
  for (let i = 0; i < n; i++) {
    const a = i * 4, kind = m.surf![a + 3], paint = m.paint!, rgb = m.surf!;
    const glow = kind === 41 ? paint[a + 3] >> 1 : kind === 40 && litUp(paint, a) ? 255 : 0;
    let color: number;
    if (kind === SIGN) {
      const c = mean[paint[a + 1]] ?? mean[0];
      color = c[0] | (c[1] << 8) | (c[2] << 16);
    } else if (kind === 40 || kind === 43) color = 0x474747;
    else if (kind === FACADE) {
      const r = (1 - 0.62 * glazed(decode(m.uv!.subarray(i * 2, i * 2 + 2), paint.subarray(a, a + 4)))) ** 0.4545;
      color = Math.round(rgb[a] * r) | (Math.round(rgb[a+1] * r) << 8) | (Math.round(rgb[a+2] * r) << 16);
    } else color = rgb[a] | (rgb[a+1] << 8) | (rgb[a+2] << 16);
    const x = coord(i, 0), y = coord(i, 1), z = coord(i, 2), value = (color | (glow << 24)) >>> 0;
    let k = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791) ^ value) & mask;
    while (ids[k]) {
      const j = ids[k] - 1;
      if (tint[j] === value && place[j * 3] === x && place[j * 3 + 1] === y && place[j * 3 + 2] === z) break;
      k = (k + 1) & mask;
    }
    if (!ids[k]) {
      tint[count] = value; place[count * 3] = x; place[count * 3 + 1] = y; place[count * 3 + 2] = z;
      ids[k] = ++count;
    }
    at[i] = ids[k] - 1;
  }
  const wide = count > 65535, index = wide ? new Uint32Array(m.index.length) : new Uint16Array(m.index.length);
  let indices = 0;
  for (let t = 0; t < m.index.length; t += 3) {
    const a = at[m.index[t]], b = at[m.index[t + 1]], c = at[m.index[t + 2]];
    if (a !== b && b !== c && a !== c) { index[indices++] = a; index[indices++] = b; index[indices++] = c; }
  }
  const words = indices * index.BYTES_PER_ELEMENT;
  const bytes = new Uint8Array(count * VERTEX + words + 2);
  bytes.set(new Uint8Array(tint.buffer, 0, count * 4));
  bytes.set(new Uint8Array(index.buffer, 0, words), count * 4);
  bytes.set(new Uint8Array(place.buffer, 0, count * 6), count * 4 + words);
  return { bytes, vertices: count, indices, min: lo, size };
}
