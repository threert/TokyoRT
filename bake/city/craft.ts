// Tools for surfaces that are painted by their vertices: a panel folded along lines, with as many corners as its paint needs,
// writing as a stencil, bolts, rolled steel, and the marks that weather leaves.
import { fractal, noise } from "@threert/sculpt";
import { layer } from "../layers.ts";
import { look, type Builder, type Look, type V3 } from "./build.ts";
import clipping from "polygon-clipping";
import earcut from "earcut";
import { outlines } from "./text.ts";

/** A place on a surface: `u` along, `v` up, `w` out of it. */
export type Place = (u: number, v: number, w: number) => V3;
/** A sheet folded along horizontal lines: `folds` are (height, depth); each span between two is flat, with an edge of its own at
 *  both sides. `coat` says what it is made of at a place, `us` where its columns stand. */
export function folded(b: Builder, at: Place, us: number[], folds: [number, number][], coat: (u: number, v: number, span: number) => Look, flip = false) {
  const o = at(us[0], 0, 0), x = away(at(us[us.length - 1], 0, 0), o), y = away(at(us[0], 1, 0), o), z = away(at(us[0], 0, 1), o);
  for (let k = 0; k + 1 < folds.length; k++) {
    const [v0, w0] = folds[k], [v1, w1] = folds[k + 1], l = Math.hypot(v1 - v0, w1 - w0); if (l < 1e-6) continue; const ny = -(w1 - w0) / l, nz = (v1 - v0) / l, n: V3 = [y[0] * ny + z[0] * nz, y[1] * ny + z[1] * nz, y[2] * ny + z[2] * nz]; let last: [number, number] | undefined;
    for (const u of us) { const i = b.vertex(...at(u, v0, w0), ...n, coat(u, v0, k)), j = b.vertex(...at(u, v1, w1), ...n, coat(u, v1, k)); if (last) { const [a, c] = last; if (flip) b.idx.push(a, j, i, a, c, j); else b.idx.push(a, i, j, a, j, c); } last = [i, j]; }
  }
  void x;
}
const away = (a: V3, o: V3): V3 => { const l = Math.hypot(a[0] - o[0], a[1] - o[1], a[2] - o[2]) || 1; return [(a[0] - o[0]) / l, (a[1] - o[1]) / l, (a[2] - o[2]) / l]; };
/** Numbers from a to b, about `step` apart, and those of `more` that lie between. */
export function spread(a: number, b: number, step: number, more: number[] = []): number[] { const n = Math.max(1, Math.round((b - a) / step)), all = Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n); for (const m of more) if (m > a + 0.004 && m < b - 0.004) all.push(m); return all.sort((p, q) => p - q).filter((v, i, l) => !i || v - l[i - 1] > 0.003); }

/** Writing as a stencil: how much of a place its letters cover, 0 to 1. Round the middle, `size` high, `pitch` metres from letter to letter. */
export function stencil(text: string, font: number, size: number, pitch: number): { half: number; at: (u: number, v: number) => number } {
  const words = text.match(/[!-~]+|[^!-~]/g) ?? [], R = 0.012, half = ((words.length - 1) * pitch + size * 1.6) / 2, W = Math.ceil(half * 2 / R), H = Math.ceil(size * 1.3 / R), ink = new Float32Array(W * H);
  words.forEach((w, i) => {
    const mid = (i - (words.length - 1) / 2) * pitch, chars = [...w], g = chars.map(c => outlines(font, c)), wide = g.reduce((s, q) => s + (q?.advance ?? 0.4), 0); let x = mid - wide * size / 2;
    for (const q of g) { if (q) for (let j = 0; j < H; j++) { const y = ((j + 0.5) * R - size * 0.65) / size + 0.37, xs: number[] = []; for (const r of q.rings) for (let a = 0; a < r.length; a++) { const p = r[a], c = r[(a + 1) % r.length]; if (p[1] <= y !== c[1] <= y) xs.push(p[0] + (y - p[1]) / (c[1] - p[1]) * (c[0] - p[0])); } xs.sort((a, c) => a - c); for (let a = 0; a + 1 < xs.length; a += 2) { const s = (x + xs[a] * size + half) / R, e = (x + xs[a + 1] * size + half) / R; for (let k = Math.max(0, Math.floor(s)); k < Math.min(W, e); k++) ink[j * W + k] = Math.min(1, ink[j * W + k] + Math.min(1, Math.min(k + 1, e) - Math.max(k, s))); } } x += (q?.advance ?? 0.4) * size; }
  });
  return { half, at: (u, v) => { const x = (u + half) / R - 0.5, y = (v + size * 0.65) / R - 0.5, i = Math.floor(x), j = Math.floor(y); if (i < 0 || j < 0 || i >= W - 1 || j >= H - 1) return 0; const a = x - i, c = y - j, o = j * W + i; return (ink[o] * (1 - a) + ink[o + 1] * a) * (1 - c) + (ink[o + W] * (1 - a) + ink[o + W + 1] * a) * c; } };
}

/** The same writing as thin sheets that lie on a folded surface: each letter cut along the folds, `off` metres in front of it. */
export function stuck(b: Builder, at: Place, text: string, font: number, size: number, pitch: number, mid: number, v: number, folds: [number, number][], coat: (u: number, v: number) => Look, { from = -Infinity, to = Infinity, sense = 1, off = 0.005 } = {}) {
  type Ring = [number, number][]; const words = text.match(/[!-~]+|[^!-~]/g) ?? [], O = at(0, 0, 0), X = away(at(1, 0, 0), O), Y = away(at(0, 1, 0), O), Z = away(at(0, 0, 1), O);
  words.forEach((w, i) => {
    const g = [...w].map(c => outlines(font, c)), wide = g.reduce((s, q) => s + (q?.advance ?? 0.4), 0); let x = (i - (words.length - 1) / 2) * pitch - wide * size / 2;
    for (const q of g) {
      const shape = q?.shapes.map(rings => rings.map(r => r.map(([a, c]): [number, number] => [mid + (x + a * size) * sense, v + (c - 0.37) * size]))) ?? []; x += (q?.advance ?? 0.4) * size; if (!shape.length) continue;
      for (let k = 0; k + 1 < folds.length; k++) {
        const [v0, w0] = folds[k], [v1, w1] = folds[k + 1]; if (v1 - v0 < 1e-4 || v1 < v - size || v0 > v + size) continue; const band: Ring = [[Math.max(from, -1e4), v0], [Math.min(to, 1e4), v0], [Math.min(to, 1e4), v1], [Math.max(from, -1e4), v1]];
        const l = Math.hypot(v1 - v0, w1 - w0), ny = -(w1 - w0) / l, nz = (v1 - v0) / l, n: V3 = [Y[0] * ny + Z[0] * nz, Y[1] * ny + Z[1] * nz, Y[2] * ny + Z[2] * nz]; let cut: Ring[][] = []; try { cut = clipping.intersection(clipping.union(shape[0] as any, ...shape.slice(1).map(s => [s]) as any) as any, [band] as any) as any; } catch { continue; }
        for (const poly of cut) {
          const rings = poly.map(r => r.slice(0, -1)), flat = rings.flat(2) as number[], holes: number[] = []; let c = 0; for (const r of rings.slice(0, -1)) holes.push(c += r.length); const t = earcut(flat, holes), ids = rings.flat().map(([u, y]) => { const o = w0 + (w1 - w0) * (y - v0) / (v1 - v0), p = at(u, y, o); return b.vertex(p[0] + n[0] * off, p[1] + n[1] * off, p[2] + n[2] * off, ...n, coat(u, y)); });
          const P = (j: number): V3 => [b.pos[ids[j] * 3], b.pos[ids[j] * 3 + 1], b.pos[ids[j] * 3 + 2]]; for (let j = 0; j < t.length; j += 3) { const [A, B, C] = [P(t[j]), P(t[j + 1]), P(t[j + 2])], e = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], f = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], s = (e[1] * f[2] - e[2] * f[1]) * n[0] + (e[2] * f[0] - e[0] * f[2]) * n[1] + (e[0] * f[1] - e[1] * f[0]) * n[2]; b.idx.push(ids[t[j]], ids[t[j + (s > 0 ? 1 : 2)]], ids[t[j + (s > 0 ? 2 : 1)]]); }
        }
      }
    }
  });
  void X;
}
export const written = (text: string, size: number, pitch: number) => (((text.match(/[!-~]+|[^!-~]/g) ?? []).length - 1) * pitch + size * 2.4) / 2;

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const ramp = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Where water has run down from an edge `below` metres above: 0 clean to 1, in streaks that thin out on the way. */
export function streaks(u: number, below: number, seed: number, reach = 1.6): number {
  const s = noise(u * 11, below * 0.25, seed) * 0.55 + noise(u * 37, below * 0.6, seed + 3) * 0.45, long = 0.35 + 0.65 * (noise(u * 7, 0, seed + 7) * 0.5 + 0.5);
  return ramp(0.02, 0.6, s) * Math.exp(-below / (reach * long)) * ramp(-0.01, 0.03, below);
}
/** Slow change from place to place, about 1. */
export const uneven = (x: number, y: number, z: number, by = 0.08) => 1 + by * fractal(x, y, z, 3);
/** A look with its colour multiplied, moved towards another, and dirt on it. */
export function coated(m: Look, by: number, dirt = 0, to?: [number, number, number], share = 0): Look {
  const t = m.tint.map((c, k) => clamp((c + ((to?.[k] ?? c) - c) * share) * by, 0, 255)) as Look["tint"]; return { ...m, tint: t, cavity: Math.round(clamp((m.cavity ?? 0) / 255 + dirt) * 255) };
}
export const RUST: [number, number, number] = [108, 62, 36], SOOT: [number, number, number] = [44, 42, 40];

/** The head of a bolt, six-sided, on a surface. */
export function bolt(b: Builder, at: Place, u: number, v: number, w: number, r: number, m: Look) {
  const N = 6, h = r * 0.75, ring = Array.from({ length: N }, (_, i) => [Math.cos(i / N * 6.2832) * r, Math.sin(i / N * 6.2832) * r]);
  for (let i = 0; i < N; i++) { const [a, c] = ring[i], [d, e] = ring[(i + 1) % N]; b.quad(at(u + a, v + c, w), at(u + d, v + e, w), at(u + d * 0.9, v + e * 0.9, w + h), at(u + a * 0.9, v + c * 0.9, w + h), m); b.quad(at(u, v, w + h), at(u + a * 0.9, v + c * 0.9, w + h), at(u + d * 0.9, v + e * 0.9, w + h), at(u, v, w + h * 1.001), m); }
}
/** Rolled steel from one place to another: an I of `w` by `h` with its web upright, `t` the thickness of its flanges. Its middle top lies on the line. */
export function girder(b: Builder, a: V3, c: V3, w: number, h: number, t: number, coat: (s: number, v: number, side: number) => Look, step = 1.2) {
  const L = Math.hypot(c[0] - a[0], c[2] - a[2]); if (L < 0.05) return; const tx = (c[0] - a[0]) / L, tz = (c[2] - a[2]) / L, P = (side: number): Place => (u, v, o) => [a[0] + tx * u - tz * o * side, a[1] + (c[1] - a[1]) * u / L + v, a[2] + tz * u + tx * o * side], us = spread(0, L, step), k = w / 2, e = t * 0.45;
  for (const s of [1, -1]) folded(b, P(s), us, [[-h, 0], [-h, k], [-h + t, k], [-h + t * 1.05, e], [-t * 1.05, e], [-t, k], [0, k]], (u, v) => coat(u, v, s), s < 0);
}
export const STEEL_PAINT = [0x8d9a92, 0x7f9198, 0x9a9c94, 0x8a8f7c, 0x6f8a80].map(h => look(h, layer.paint, 0.55));
