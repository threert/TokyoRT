// Pictures as the GPU keeps them: BC7, a byte a pixel in place of four, with all their mips. Only mode 6 of the format: one line through
// the colours of 4 by 4 pixels, sixteen steps on it, ends of seven bits and a shared one. (Khronos Data Format Specification, 20.)
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";

const STEPS = [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64];
const px = new Float32Array(64), e = [new Float32Array(4), new Float32Array(4)], q = [new Int32Array(4), new Int32Array(4)], bit = [0, 0], idx = new Uint8Array(16), best = { err: 0, q: [new Int32Array(4), new Int32Array(4)], bit: [0, 0], idx: new Uint8Array(16) };

/** The end that seven bits and the shared one can say, nearest to what is wanted. */
function snap(k: number) {
  let least = Infinity; const w = e[k];
  for (let p = 0; p < 2; p++) { let err = 0; for (let c = 0; c < 4; c++) { const v = Math.max(0, Math.min(127, Math.round((w[c] - p) / 2))) * 2 + p, d = v - w[c]; err += d * d; } if (err < least) { least = err; bit[k] = p; } }
  for (let c = 0; c < 4; c++) q[k][c] = Math.max(0, Math.min(127, Math.round((w[c] - bit[k]) / 2)));
}
/** Which step every pixel takes, and what that costs. */
function choose(): number {
  const a0 = q[0][0] * 2 + bit[0], a1 = q[0][1] * 2 + bit[0], a2 = q[0][2] * 2 + bit[0], a3 = q[0][3] * 2 + bit[0], d0 = q[1][0] * 2 + bit[1] - a0, d1 = q[1][1] * 2 + bit[1] - a1, d2 = q[1][2] * 2 + bit[1] - a2, d3 = q[1][3] * 2 + bit[1] - a3, n = d0 * d0 + d1 * d1 + d2 * d2 + d3 * d3; let total = 0;
  for (let i = 0; i < 16; i++) {
    const r = px[i * 4] - a0, g = px[i * 4 + 1] - a1, b = px[i * 4 + 2] - a2, a = px[i * 4 + 3] - a3, t = n ? (r * d0 + g * d1 + b * d2 + a * d3) / n : 0, s = Math.max(0, Math.min(15, Math.round(t * 15))); let least = Infinity;
    for (let k = Math.max(0, s - 1); k <= Math.min(15, s + 1); k++) { const w = STEPS[k] / 64, x = r - d0 * w, y = g - d1 * w, z = b - d2 * w, v = a - d3 * w, err = x * x + y * y + z * z + v * v; if (err < least) { least = err; idx[i] = k; } }
    total += least;
  }
  return total;
}
function keep(err: number) { if (err >= best.err) return; best.err = err; for (let k = 0; k < 2; k++) { best.q[k].set(q[k]); best.bit[k] = bit[k]; } best.idx.set(idx); }
/** The 16 pixels in `px` to 16 bytes. */
function block(out: Uint8Array, at: number) {
  const m = [0, 0, 0, 0]; for (let i = 0; i < 64; i++) m[i & 3] += px[i] / 16;
  // The direction in which the colours spread, by powers of their covariance.
  const C = new Float64Array(16); for (let i = 0; i < 16; i++) for (let a = 0; a < 4; a++) for (let b = a; b < 4; b++) C[a * 4 + b] += (px[i * 4 + a] - m[a]) * (px[i * 4 + b] - m[b]);
  let v = [C[0] + 1e-3, C[5] + 1.1e-3, C[10] + 0.9e-3, C[15]]; for (let k = 0; k < 6; k++) { const w = [0, 0, 0, 0]; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) w[a] += C[a <= b ? a * 4 + b : b * 4 + a] * v[b]; const l = Math.hypot(w[0], w[1], w[2], w[3]); if (l < 1e-6) break; v = w.map(x => x / l); }
  const l = Math.hypot(v[0], v[1], v[2], v[3]) || 1; v = v.map(x => x / l); let lo = 0, hi = 0;
  for (let i = 0; i < 16; i++) { let t = 0; for (let c = 0; c < 4; c++) t += (px[i * 4 + c] - m[c]) * v[c]; lo = Math.min(lo, t); hi = Math.max(hi, t); }
  for (let c = 0; c < 4; c++) { e[0][c] = m[c] + v[c] * lo; e[1][c] = m[c] + v[c] * hi; }
  best.err = Infinity; snap(0); snap(1); keep(choose());
  // The ends that fit the steps best, twice.
  for (let round = 0; round < 2 && best.err > 8; round++) {
    let aa = 0, ab = 0, bb = 0; const A = [0, 0, 0, 0], B = [0, 0, 0, 0]; for (let i = 0; i < 16; i++) { const w = STEPS[idx[i]] / 64, u = 1 - w; aa += u * u; ab += u * w; bb += w * w; for (let c = 0; c < 4; c++) { A[c] += u * px[i * 4 + c]; B[c] += w * px[i * 4 + c]; } }
    const det = aa * bb - ab * ab; if (Math.abs(det) < 1e-6) break; for (let c = 0; c < 4; c++) { e[0][c] = Math.max(0, Math.min(255, (A[c] * bb - B[c] * ab) / det)); e[1][c] = Math.max(0, Math.min(255, (B[c] * aa - A[c] * ab) / det)); }
    snap(0); snap(1); keep(choose());
  }
  // The first pixel's step has one bit less: it must be below eight.
  const s = best.idx[0] > 7 ? 1 : 0; let pos = 0; out.fill(0, at, at + 16);
  const put = (x: number, n: number) => { for (let i = 0; i < n; i++, pos++) if (x >> i & 1) out[at + (pos >> 3)] |= 1 << (pos & 7); };
  put(64, 7); for (let c = 0; c < 4; c++) { put(best.q[s][c], 7); put(best.q[1 - s][c], 7); } put(best.bit[s], 1); put(best.bit[1 - s], 1);
  for (let i = 0; i < 16; i++) put(s ? 15 - best.idx[i] : best.idx[i], i ? 4 : 3);
}
/** One picture of `size` by `size` pixels. Also says the sum of squares that it is off. */
function encode(rgba: Uint8Array, size: number, out: Uint8Array, at: number): number {
  let off = 0; for (let y = 0; y < size; y += 4) for (let x = 0; x < size; x += 4, at += 16) { for (let j = 0; j < 4; j++) for (let i = 0; i < 16; i++) px[j * 16 + i] = rgba[((y + j) * size + x) * 4 + i]; block(out, at); off += best.err; } return off;
}
const half = (a: Uint8Array, size: number): Uint8Array => { const n = size / 2, o = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 4; c++) { const i = (y * 2 * size + x * 2) * 4 + c; o[(y * n + x) * 4 + c] = (a[i] + a[i + 4] + a[i + size * 4] + a[i + size * 4 + 4] + 2) >> 2; } return o; };

/** Pictures of `size` by `size` pixels out of what `bc7` makes, RGBA. It knows the one mode that is used here. */
export function unpack(blocks: Uint8Array, size: number, layers: number): Uint8Array {
  const o = new Uint8Array(size * size * 4 * layers), side = size / 4; if (blocks.length !== size * size * layers) throw new Error(`${blocks.length} bytes are not ${layers} pictures of ${size}`);
  for (let at = 0; at < blocks.length; at += 16) {
    let pos = 7; const get = (n: number) => { let v = 0; for (let i = 0; i < n; i++, pos++) v |= (blocks[at + (pos >> 3)] >> (pos & 7) & 1) << i; return v; }; if ((blocks[at] & 127) !== 64) throw new Error("not a block of mode 6");
    const ends = [0, 1, 2, 3].map(() => [get(7), get(7)]), p = [get(1), get(1)], b = at / 16, l = Math.floor(b / (side * side)), x = b % side * 4, y = Math.floor(b / side) % side * 4;
    for (let i = 0; i < 16; i++) { const w = STEPS[get(i ? 4 : 3)], to = (l * size * size + (y + (i >> 2)) * size + x + (i & 3)) * 4; for (let c = 0; c < 4; c++) o[to + c] = (ends[c][0] * 2 + p[0]) * (64 - w) + (ends[c][1] * 2 + p[1]) * w + 32 >> 6; }
  }
  return o;
}

/** Bytes of one level of all layers; levels go down to 4 by 4 pixels. */
export const levels = (size: number): number => Math.log2(size) - 1;
type Job = { from: SharedArrayBuffer; to: SharedArrayBuffer; size: number; layers: number; next: SharedArrayBuffer; off: SharedArrayBuffer };
/** An array of pictures, RGBA, one after the other: level after level, in each layer after layer. */
export async function bc7(rgba: Uint8Array, size: number, layers: number): Promise<{ bin: Uint8Array; /** Noise against the picture, in decibels, for each layer. */ psnr: number[] }> {
  let bytes = 0; for (let k = 0; k < levels(size); k++) bytes += (size >> k) ** 2 * layers;
  const from = new SharedArrayBuffer(rgba.length), to = new SharedArrayBuffer(bytes), next = new SharedArrayBuffer(4), off = new SharedArrayBuffer(8 * layers); new Uint8Array(from).set(rgba);
  await Promise.all(Array.from({ length: Math.min(layers, availableParallelism()) }, () => new Promise<void>((done, fail) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { from, to, size, layers, next, off } satisfies Job }); w.on("message", () => done()); w.on("error", fail); })));
  return { bin: new Uint8Array(to), psnr: [...new Float64Array(off)].map(x => 10 * Math.log10(255 * 255 * size * size * 4 / Math.max(1, x))) };
}
if (!isMainThread && workerData?.next) {
  const { from, to, size, layers, next, off } = workerData as Job, out = new Uint8Array(to), n = new Int32Array(next), err = new Float64Array(off);
  for (let i = Atomics.add(n, 0, 1); i < layers; i = Atomics.add(n, 0, 1)) { let a = new Uint8Array(from, i * size * size * 4, size * size * 4), base = 0; for (let k = 0, s = size; k < levels(size); k++, s /= 2) { const o = encode(a, s, out, base + i * s * s); if (!k) err[i] = o; base += s * s * layers; if (s > 4) a = half(a, s) as typeof a; } }
  parentPort!.postMessage(0);
}
