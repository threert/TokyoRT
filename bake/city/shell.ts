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
  const round = (v: number) => Math.round(v * 1000) / 1000, lo = min.map(v => round(v - 0.0005)), size = max.map((v, k) => round(Math.max(v - lo[k], 0.01) + 0.001)), ids = new Map<string, number>(), at = new Uint32Array(n), place: number[] = [], tint: number[] = [];
  for (let i = 0; i < n; i++) {
    const kind = m.surf![i * 4 + 3], level = m.paint![i * 4 + 3] >> 1, glass = kind === 40 || kind === 43, c = kind === SIGN ? mean[m.paint![i * 4 + 1]] ?? mean[0] : glass ? [71, 71, 71] : kind === FACADE ? [0, 1, 2].map(k => Math.round(m.surf![i * 4 + k] * (1 - 0.62 * glazed(decode(m.uv!.subarray(i * 2, i * 2 + 2), m.paint!.subarray(i * 4, i * 4 + 4)))) ** 0.4545)) : m.surf!.subarray(i * 4, i * 4 + 3), glow = kind === 41 ? level : kind === 40 && litUp(m.paint!, i * 4) ? 255 : 0;
    const q = [0, 1, 2].map(k => Math.min(65535, Math.max(0, Math.round((P[i * 3 + k] - lo[k]) / size[k] * 65535)))), key = `${q.join()},${c[0]},${c[1]},${c[2]},${glow}`; let j = ids.get(key); if (j === undefined) { ids.set(key, j = place.length / 3); place.push(...q); tint.push(c[0], c[1], c[2], glow); } at[i] = j;
  }
  const index: number[] = []; for (let t = 0; t < m.index.length; t += 3) { const a = at[m.index[t]], b = at[m.index[t + 1]], c = at[m.index[t + 2]]; if (a !== b && b !== c && a !== c) index.push(a, b, c); }
  const count = place.length / 3, wide = count > 65535, bytes = new Uint8Array(count * VERTEX + index.length * (wide ? 4 : 2) + 2); // The colours first: they and wide indices start on whole words.
  bytes.set(tint, 0); const head = count * 4, words = wide ? Uint32Array.from(index) : Uint16Array.from(index); bytes.set(new Uint8Array(words.buffer), head); bytes.set(new Uint8Array(Uint16Array.from(place).buffer), head + words.byteLength);
  return { bytes, vertices: count, indices: index.length, min: lo, size };
}
