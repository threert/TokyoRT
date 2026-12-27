// The survey's ground is a height every five metres of whatever is there without the houses: a pavement below a terrace comes out as a
// slope across it, and water, which a laser does not see, as a plane from one bank to the other. Here streets get the ground
// they are built on, level from side to side along their own fall, and water its own level below its banks. What is left of a
// step stands behind the pavement, where walls hold it.
import { GREEN, ISLAND, LOT, PARK, ROAD, SEA, WALK, WATER, type Manifest, type Raster } from "./data.ts";

type Land = { t: Manifest["terrain"]; heights: Float32Array };
export type Way = { pts: number[]; /** Numbers to a point: x, z the first and the last. */ size: 2 | 3 };
const ALONG = 2.5, REACH = 27, FREE = 1.1;

export function grade({ t, heights: H }: Land, r: Raster, ways: Way[]): { water: Float32Array; steps: Float32Array } {
  const { w, h, step, x0, z0 } = t, kind = new Uint8Array(w * h).fill(255), by = new Uint8Array(w * h);
  const at = (x: number, z: number) => { const i = Math.floor((x - r.x0) / r.step), j = Math.floor((z - r.z0) / r.step); return i < 0 || j < 0 || i >= r.w || j >= r.h ? 255 : r.ground[j * r.w + i]; }, paved = (k: number) => k === ROAD || k === WALK || k === ISLAND;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) kind[j * w + i] = at(x0 + i * step, z0 + j * step);
  // A height counts for the four squares round it: 1 if there is street in them, 2 if there is water.
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = x0 + i * step, z = z0 + j * step; let f = 0; for (let b = -4; b <= 4; b++) for (let a = -4; a <= 4; a++) { const k = at(x + a * step / 4.2, z + b * step / 4.2); if (paved(k)) f |= 1; else if (k === WATER) f |= 2; } by[j * w + i] = f; }
  const level = water(H, kind, w, h);

  // The fall of each street along its middle.
  const raw = H.slice(), get = (x: number, z: number) => { const fx = Math.min(Math.max((x - x0) / step, 0), w - 1.001), fz = Math.min(Math.max((z - z0) / step, 0), h - 1.001), i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j, o = j * w + i; return (raw[o] * (1 - a) + raw[o + 1] * a) * (1 - b) + (raw[o + w] * (1 - a) + raw[o + w + 1] * a) * b; };
  type Line = { x: Float64Array; z: Float64Array; y: Float64Array; a: string; b: string }; const lines: Line[] = [], ends = new Map<string, number[]>(), name = (x: number, z: number) => `${Math.round(x)},${Math.round(z)}`;
  for (const { pts, size } of ways) {
    const X: number[] = [], Z: number[] = []; let near = false;
    for (let k = 0; k + size < pts.length; k += size) { const ax = pts[k], az = pts[k + size - 1], bx = pts[k + size], bz = pts[k + size * 2 - 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / ALONG)); for (let s = 0; s < n; s++) { X.push(ax + (bx - ax) * s / n); Z.push(az + (bz - az) * s / n); } if (k + size * 2 >= pts.length) { X.push(bx); Z.push(bz); } }
    for (let i = 0; i < X.length && !near; i++) near = X[i] > x0 && Z[i] > z0 && X[i] < x0 + (w - 1) * step && Z[i] < z0 + (h - 1) * step; if (!near || X.length < 2) continue;
    const n = X.length, own = X.map((x, i) => get(x, Z[i])), y = new Float64Array(n); for (let i = 0; i < n; i++) { let s = 0, m = 0; for (let k = -6; k <= 6; k++) { const g = Math.exp(-k * k / 12), o = Math.min(n - 1, Math.max(0, i + k)); s += own[o] * g; m += g; } y[i] = s / m; }
    const l: Line = { x: Float64Array.from(X), z: Float64Array.from(Z), y, a: name(X[0], Z[0]), b: name(X[n - 1], Z[n - 1]) }; lines.push(l);
    for (const [k, v] of [[l.a, y[0]], [l.b, y[n - 1]]] as const) { const q = ends.get(k); if (q) q.push(v); else ends.set(k, [v]); }
  }
  // Streets that meet do so at one height.
  for (const l of lines) { const n = l.y.length, mean = (k: string) => { const q = ends.get(k)!; return q.reduce((s, v) => s + v, 0) / q.length; }, da = mean(l.a) - l.y[0], db = mean(l.b) - l.y[n - 1], far = Math.max(2, Math.min(n - 1, 10)); for (let i = 0; i < n; i++) l.y[i] += da * Math.max(0, 1 - i / far) + db * Math.max(0, 1 - (n - 1 - i) / far); }
  const sum = new Float64Array(w * h), all = new Float64Array(w * h), least = new Float32Array(w * h).fill(Infinity), d2 = new Float32Array(w * h), yy = new Float32Array(w * h), seen = new Int32Array(w * h).fill(-1), n = Math.ceil(REACH / step);
  lines.forEach((l, id) => {
    const list: number[] = [];
    for (let s = 0; s < l.x.length; s++) { const x = (l.x[s] - x0) / step, z = (l.z[s] - z0) / step; for (let j = Math.max(0, Math.ceil(z - n)); j <= Math.min(h - 1, Math.floor(z + n)); j++) for (let i = Math.max(0, Math.ceil(x - n)); i <= Math.min(w - 1, Math.floor(x + n)); i++) { const o = j * w + i; if (!(by[o] & 1)) continue; const e = ((i - x) ** 2 + (j - z) ** 2) * step * step; if (e > REACH * REACH) continue; if (seen[o] !== id) { seen[o] = id; d2[o] = Infinity; list.push(o); } if (e < d2[o]) { d2[o] = e; yy[o] = l.y[s]; } } }
    for (const o of list) { const g = 1 / (d2[o] + 3) ** 3; sum[o] += g * yy[o]; all[o] += g; least[o] = Math.min(least[o], d2[o]); }
  });
  for (let o = 0; o < w * h; o++) if (all[o] > 0) { const y = sum[o] / all[o], d = Math.sqrt(least[o]), free = Math.min(FREE, 0.04 + 0.035 * d), e = H[o] - y, to = y + Math.max(-free, Math.min(free, e)); if (kind[o] !== SEA) H[o] = to; }
  for (let o = 0; o < w * h; o++) if (!(Math.abs(H[o]) < 1e4)) throw new Error(`no height at ${x0 + o % w * step}, ${z0 + Math.floor(o / w) * step}`);
  return { water: level, steps: steps(H, kind, by, w, h) };
}

/** Where the ground is flat above and below and steep between, a wall holds it: for every height that has such a step beside it, and is not in a
 *  street, the lowest and the highest round it; NaN elsewhere. Even slopes have the same height half-way between those, and stay as they are. */
function steps(H: Float32Array, kind: Uint8Array, by: Uint8Array, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h * 2).fill(NaN);
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    const o = j * w + i; if (by[o] & 3 || kind[o] === SEA || kind[o] === 255) continue; let lo = Infinity, hi = -Infinity; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const y = H[o + b * w + a]; lo = Math.min(lo, y); hi = Math.max(hi, y); }
    if (hi - lo > 1.3) { out[o * 2] = lo; out[o * 2 + 1] = hi; }
  }
  return out;
}

/** Water lies a little below the lowest of its banks near by, unless the survey has it lower. Returns its level at every height in or beside it,
 *  NaN elsewhere; in the ground itself the banks go on level into it. */
function water(H: Float32Array, kind: Uint8Array, w: number, h: number): Float32Array {
  const out = new Float32Array(w * h).fill(NaN), wet: number[] = [], R = 6;
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) if (kind[j * w + i] === WATER) wet.push(j * w + i);
  const v = new Float32Array(w * h).fill(Infinity), land = (k: number) => k === LOT || k === ROAD || k === WALK || k === GREEN || k === PARK || k === ISLAND;
  for (const o of wet) { const i0 = o % w, j0 = (o - i0) / w, near: number[] = []; for (let j = Math.max(0, j0 - R); j <= Math.min(h - 1, j0 + R); j++) for (let i = Math.max(0, i0 - R); i <= Math.min(w - 1, i0 + R); i++) if (land(kind[j * w + i])) near.push(H[j * w + i]); if (near.length > 2) { near.sort((a, b) => a - b); v[o] = near[Math.floor(near.length * 0.06)] - 1.1; } }
  const spread = (list: number[]) => { for (const o of list) for (const q of [o - 1, o + 1, o - w, o + w]) if (v[q] + 0.03 < v[o]) v[o] = v[q] + 0.03; }, back = wet.toReversed(); for (let k = 0; k < 24; k++) spread(k % 2 ? back : wet);
  for (const o of wet) v[o] = Math.min(v[o], H[o]);
  for (let k = 0; k < 12; k++) for (const o of k % 2 ? back : wet) { let s = v[o], m = 1; for (const q of [o - 1, o + 1, o - w, o + w]) if (kind[q] === WATER && v[q] < 1e6) { s += v[q]; m++; } v[o] = s / m; }
  for (const o of wet) out[o] = v[o];
  // On beyond it, for what lies between two heights, and under what crosses it.
  let front = wet; for (let k = 0; k < 7; k++) { const next = new Map<number, number>(); for (const o of front) { const i = o % w, j = (o - i) / w; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = o + b * w + a; if (i + a < 0 || i + a >= w || j + b < 0 || j + b >= h || !Number.isNaN(out[q]) || next.has(q) || kind[q] === SEA) continue; let s = 0, m = 0; for (let d = -1; d <= 1; d++) for (let c = -1; c <= 1; c++) { const y = out[q + d * w + c]; if (y === y && y !== undefined) { s += y; m++; } } next.set(q, s / m); } } for (const [q, y] of next) out[q] = y; front = [...next.keys()]; }
  // Beside it the survey has made up some of the land as well: what lies in the same false plane as the water next to it. Banks, made up or not,
  // go on from the land that is known, for a few heights into the water; further out nobody asks.
  const dry = new Uint8Array(w * h); let rim = wet.slice(); for (let o = 0; o < w * h; o++) if (kind[o] !== WATER) dry[o] = 1;
  { const made: number[] = [], raw = H; for (let j = 2; j < h - 2; j++) for (let i = 2; i < w - 2; i++) { const o = j * w + i; if (kind[o] === WATER || kind[o] === SEA) continue; let same = false, low = Infinity; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const q = o + b * w + a; if (kind[q] === WATER) { if (Math.abs(raw[q] - raw[o]) < 0.4) same = true; } else low = Math.min(low, raw[q]); } if (same && raw[o] > low + 0.8) made.push(o); } for (const o of made) { dry[o] = 0; rim.push(o); } }
  for (let k = 0; k < 5; k++) { const next: [number, number][] = []; rim = rim.filter(o => { let s = 0, m = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const q = o + b * w + a; if (dry[q]) { const g = a && b ? 0.7 : 1; s += H[q] * g; m += g; } } if (!m) return true; next.push([o, s / m]); return false; }); for (const [o, y] of next) { H[o] = y; dry[o] = 1; } }
  for (const o of rim) if (kind[o] === WATER) H[o] = out[o];
  return out;
}
