// What holds things up and leads to them: walks of grating along signs, the frame behind a board on a roof, pipes from the
// machines to where they go into the house, decks for machines, a scaffold round a building in repair. Without these a sign
// or a machine only touches the wall; with them it belongs to it.
import { layer } from "../layers.ts";
import { look, type Builder, type Look, type V3 } from "./build.ts";
import type { Dice } from "./data.ts";
import { write } from "./text.ts";

/** A line on the ground to build along: its start, the way it runs, and the way out from it. */
export type Line = { x: number; z: number; tx: number; tz: number; nx: number; nz: number };
export const spot = (f: Line, u: number, y: number, w: number): V3 => [f.x + f.tx * u + f.nx * w, y, f.z + f.tz * u + f.nz * w];
const ZINC = look(0xa2a8aa, layer.metal, 0.5, 0.6), PLINTH = look(0xa5a39d, layer.concrete, 0.95), LAGGED = look(0xc9ccca, layer.metal, 0.4, 0.55), WHITE = look(0xdedcd4, layer.paint, 0.5);
/** What such steel is painted: mostly zinc, some in the red of rust paint, grey or green. */
export const steelOf = (d: Dice): Look => d.weigh([[4, ZINC], [2.2, look(0x5e4036, layer.paint, 0.6)], [2, look(0x6a7073, layer.paint, 0.55)], [1, look(0x43594c, layer.paint, 0.6)], [1, look(0x383b3d, layer.paint, 0.5)]] as const);

/** Rails with their posts along a line at `w`, from height `y`. */
export function railing(b: Builder, f: Line, u0: number, u1: number, y: number, w: number, m: Look, high = 1.05) {
  const n = Math.max(1, Math.round((u1 - u0) / 1.5)); for (let i = 0; i <= n; i++) { const u = u0 + (u1 - u0) * i / n; b.bar([spot(f, u, y, w), spot(f, u, y + high, w)], 0.02, m, 6); }
  for (const h of [high, high * 0.55]) b.bar([spot(f, u0, y + h, w), spot(f, u1, y + h, w)], 0.018, m, 6);
  b.slab([f.x, 0, f.z], f.tx, f.tz, u0, u1, y, y + 0.1, w - 0.003, w + 0.003, m, { bevel: 0, skip: "lr" });
}
/** A walk of grating between `w0` and `w1`, on brackets against the wall if `hung`; rails on the outer side, the inner one or both. */
export function walk(b: Builder, f: Line, u0: number, u1: number, y: number, w0: number, w1: number, m: Look, { hung = true, rails = "out" }: { hung?: boolean; rails?: "out" | "in" | "both" | "none" } = {}) {
  const O: V3 = [f.x, 0, f.z], n = Math.max(2, Math.round((u1 - u0) / 0.13)), dark: Look = { ...m, cavity: 40 };
  for (let i = 0; i < n; i++) { const a = u0 + (u1 - u0) * (i + 0.2) / n, e = a + (u1 - u0) / n * 0.55; b.quad(spot(f, a, y, w1), spot(f, e, y, w1), spot(f, e, y, w0), spot(f, a, y, w0), dark); b.quad(spot(f, a, y - 0.03, w0), spot(f, e, y - 0.03, w0), spot(f, e, y - 0.03, w1), spot(f, a, y - 0.03, w1), dark); }
  for (const w of [w0 + 0.02, w1 - 0.02]) b.slab(O, f.tx, f.tz, u0, u1, y - 0.09, y + 0.006, w - 0.02, w + 0.02, m, { bevel: 0.003 });
  const k = Math.max(1, Math.round((u1 - u0) / 1.9)); for (let i = 0; i <= k; i++) { const u = Math.min(u1 - 0.04, Math.max(u0 + 0.04, u0 + (u1 - u0) * i / k)); b.beam(spot(f, u, y - 0.12, w0 - (hung ? 0.03 : 0)), spot(f, u, y - 0.12, w1), 0.05, 0.06, m); if (hung) b.bar([spot(f, u, y - 0.14, w1 - 0.08), spot(f, u, y - 0.14 - (w1 - w0) * 0.8, Math.min(w0, 0))], 0.02, m, 5); }
  if (rails === "out" || rails === "both") railing(b, f, u0, u1, y, w1 - 0.02, m); if (rails === "in" || rails === "both") railing(b, f, u0, u1, y, w0 + 0.02, m);
  if (rails !== "none") for (const u of [u0, u1]) for (const h of [1.05, 0.58]) b.bar([spot(f, u, y + h, w0 + 0.02), spot(f, u, y + h, w1 - 0.02)], 0.018, m, 5);
}
/** The two ends of a kitchen's duct on a wall: a bend where it comes out, a hood at the top that looks down. */
export function cowl(b: Builder, f: Line, u: number, y0: number, y1: number, top = y1) {
  const O: V3 = [f.x, 0, f.z], tin = look(0xa9afb0, layer.metal, 0.45, 0.6); b.finished.push(spot(f, u, y0, 0), spot(f, u, y1, 0)); b.slab(O, f.tx, f.tz, u - 0.26, u + 0.26, y0 - 0.42, y0 + 0.06, -0.02, 0.5, tin, { bevel: 0.03, skip: "b" }); if (top > y1) b.slab(O, f.tx, f.tz, u - 0.2, u + 0.2, y1 - 0.1, top, 0.07, 0.45, tin, { bevel: 0.012 });
  b.slab(O, f.tx, f.tz, u - 0.27, u + 0.27, top - 0.06, top + 0.34, 0.04, 0.72, tin, { bevel: 0.05 }); b.slab(O, f.tx, f.tz, u - 0.21, u + 0.21, top - 0.075, top - 0.05, 0.46, 0.68, look(0x1e1e20, layer.paint, 0.9), { bevel: 0 });
}
/** A ladder from `y0` to `y1`, with hoops round it above the height of a man. */
export function rungs(b: Builder, f: Line, u: number, y0: number, y1: number, w: number, m: Look, cage = true) {
  for (const s of [-0.2, 0.2]) b.bar([spot(f, u + s, y0, w), spot(f, u + s, y1, w)], 0.018, m, 5); for (let y = y0 + 0.25; y < y1 - 0.05; y += 0.3) b.bar([spot(f, u - 0.2, y, w), spot(f, u + 0.2, y, w)], 0.011, m, 4);
  if (!cage || y1 - y0 < 3.4) return;
  const loop = (y: number) => [-1, -0.75, -0.35, 0, 0.35, 0.75, 1].map(t => spot(f, u + Math.sin(t * 1.9) * 0.36, y, w + 0.33 + Math.cos(t * 1.9) * 0.36)), tops: V3[][] = []; for (let y = y0 + 2.2; y <= y1; y += 0.95) { const p = loop(y); tops.push(p); b.bar(p, 0.012, m, 4); }
  if (tops.length > 1) for (const k of [1, 3, 5]) b.bar([tops[0][k], tops[tops.length - 1][k]], 0.01, m, 4);
}

/** The frame behind a board on a roof: two rows of posts on their plinths, tied and braced, with a walk at the foot of the board
 *  and one behind it. `f` lies in the back of the board; the roof is at `foot`, the board from `y0` to `y1`. */
export function stand(b: Builder, f: Line, u0: number, u1: number, foot: number, y0: number, y1: number, m: Look, d: Dice) {
  const W = u1 - u0, deep = Math.min(1.9, Math.max(1.1, (y1 - foot) * 0.32)), n = Math.max(1, Math.round(W / 2.5)), rows = Math.max(1, Math.round((y1 - foot) / 1.9)), O: V3 = [f.x, 0, f.z], U = (i: number) => u0 + 0.12 + (W - 0.24) * i / n, Y = (j: number) => foot + 0.3 + (y1 - 0.12 - foot - 0.3) * j / rows, front = -0.1, back = -deep;
  for (const w of [front, back]) {
    for (let i = 0; i <= n; i++) { b.slab(O, f.tx, f.tz, U(i) - 0.2, U(i) + 0.2, foot - 0.02, foot + 0.24, w - 0.2, w + 0.2, PLINTH, { bevel: 0.015, skip: "d" }); b.slab(O, f.tx, f.tz, U(i) - 0.12, U(i) + 0.12, foot + 0.24, foot + 0.256, w - 0.12, w + 0.12, m, { bevel: 0 }); b.beam(spot(f, U(i), foot + 0.24, w), spot(f, U(i), w === back ? Y(rows - 1) : y1 - 0.08, w), 0.1, 0.1, m); }
    for (let j = 0; j <= rows - (w === back ? 1 : 0); j++) b.beam(spot(f, u0, Y(j), w), spot(f, u1, Y(j), w), 0.06, 0.075, m);
  }
  for (let i = 0; i <= n; i++) for (let j = 0; j < rows; j++) { b.beam(spot(f, U(i), Y(j), front), spot(f, U(i), Y(j), back), 0.05, 0.06, m); b.bar([spot(f, U(i), Y(j) + 0.03, back), spot(f, U(i), Y(j + 1) - 0.03, front)], 0.02, m, 5); }
  // Crosses in every other field of the back.
  for (let i = 0; i < n; i++) for (let j = 0; j < rows - 1; j++) if ((i + j) % 2 === 0) { b.bar([spot(f, U(i), Y(j), back - 0.03), spot(f, U(i + 1), Y(j + 1), back - 0.03)], 0.014, m, 5); b.bar([spot(f, U(i + 1), Y(j), back + 0.03), spot(f, U(i), Y(j + 1), back + 0.03)], 0.014, m, 5); }
  if (y0 - foot > 0.9) walk(b, f, u0 - 0.1, u1 + 0.1, y0 - 0.28, 0.02, 0.72, m, { rails: "out" });
  if (rows > 1) { walk(b, f, u0 + 0.05, u1 - 0.05, Y(1) + 0.05, back + 0.1, back + 0.75, m, { hung: false, rails: "none" }); rungs(b, { ...f, nx: -f.nx, nz: -f.nz }, d.chance(0.5) ? u0 + 0.6 : u1 - 0.6, foot, Y(rows - 1) + 0.2, deep + 0.1, m, false); }
}

/** Pipes side by side along corners on a flat roof, on sleepers; `up` is how high they lie. They bend with the line. */
export function pipes(b: Builder, line: [number, number][], y: number, count: number, r: number, m: Look) {
  if (line.length < 2) return; const gap = r * 2.5, half = (count - 1) / 2, dir = line.slice(1).map((p, i) => { const l = Math.hypot(p[0] - line[i][0], p[1] - line[i][1]) || 1; return [(p[0] - line[i][0]) / l, (p[1] - line[i][1]) / l, l]; });
  const shift = (i: number, o: number): [number, number] => { const a = dir[Math.max(0, i - 1)], c = dir[Math.min(dir.length - 1, i)], nx = -(a[1] + c[1]), nz = a[0] + c[0], k = nx * -c[1] + nz * c[0]; return Math.abs(k) < 0.2 ? [line[i][0] - c[1] * o, line[i][1] + c[0] * o] : [line[i][0] + nx / k * o, line[i][1] + nz / k * o]; };
  for (let k = 0; k < count; k++) { const o = (k - half) * gap, pts: V3[] = line.map((_, i) => { const [x, z] = shift(i, o); return [x, y + r + 0.12, z]; }), out: V3[] = []; pts.forEach((p, i) => { if (!i || i === pts.length - 1) { out.push(p); return; } const a = dir[i - 1], c = dir[i], t = Math.min(0.14 + r, a[2] / 3, c[2] / 3); out.push([p[0] - a[0] * t, p[1], p[2] - a[1] * t], [p[0] - a[0] * t * 0.3 + c[0] * t * 0.3, p[1], p[2] - a[1] * t * 0.3 + c[1] * t * 0.3], [p[0] + c[0] * t, p[1], p[2] + c[1] * t]); }); b.bar(out, r, k % 3 === 2 ? WHITE : m, 7); }
  for (const [i, [dx, dz, l]] of dir.entries()) { const s = Math.max(1, Math.round(l / 1.6)); for (let j = 0; j < s; j++) { const t = (j + 0.5) * l / s, w = half * gap + r + 0.08; b.slab([line[i][0] + dx * t, y, line[i][1] + dz * t], dx, dz, -0.05, 0.05, -0.01, 0.11, -w, w, PLINTH, { bevel: 0.008, skip: "d" }); b.slab([line[i][0] + dx * t, y, line[i][1] + dz * t], dx, dz, -0.015, 0.015, 0.12 + r * 2, 0.128 + r * 2, -w, w, ZINC, { bevel: 0 }); } }
}
/** The little house on a roof through which pipes go down. */
export function hutch(b: Builder, x: number, z: number, y: number, tx: number, tz: number, wall: Look) {
  const o: V3 = [x, y, z]; b.slab(o, tx, tz, -0.55, 0.55, -0.02, 0.85, -0.35, 0.35, { ...wall, layer: layer.concrete }, { bevel: 0.015, skip: "d" }); b.slab(o, tx, tz, -0.64, 0.64, 0.85, 0.93, -0.44, 0.44, PLINTH, { bevel: 0.012 });
  for (let i = 0; i < 5; i++) b.slab(o, tx, tz, -0.36, 0.36, 0.25 + i * 0.09, 0.3 + i * 0.09, 0.35, 0.385, ZINC, { bevel: 0.004, skip: "b" });
}
/** A deck of steel over a roof for its machines, its top at `y + up`; blades before them on the side `f` looks to. Middle at (0, 0) of `f`. */
export function deck(b: Builder, f: Line, w: number, dep: number, y: number, up: number, screen: number, m: Look, d: Dice) {
  const n = Math.max(1, Math.round(w / 2.8)), O: V3 = [f.x, 0, f.z], h = w / 2, e = dep / 2, top = y + up;
  for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { const u = -h + 0.1 + (w - 0.2) * i / n, v = s * (e - 0.1); b.slab(O, f.tx, f.tz, u - 0.2, u + 0.2, y - 0.02, y + 0.2, v - 0.2, v + 0.2, PLINTH, { bevel: 0.015, skip: "d" }); b.beam(spot(f, u, y + 0.2, v), spot(f, u, top - 0.2, v), 0.13, 0.13, m); if (up > 1.6 && i < n && (i === 0 || i === n - 1)) { const q = -h + 0.1 + (w - 0.2) * (i + 1) / n; b.bar([spot(f, u, y + 0.35, v), spot(f, q, top - 0.3, v)], 0.018, m, 5); b.bar([spot(f, q, y + 0.35, v), spot(f, u, top - 0.3, v)], 0.018, m, 5); } }
  for (const v of [-e + 0.1, 0, e - 0.1]) b.beam(spot(f, -h, top - 0.15, v), spot(f, h, top - 0.15, v), 0.12, 0.2, m); for (let i = 0; i <= n * 2; i++) { const u = -h + 0.08 + (w - 0.16) * i / (n * 2); b.beam(spot(f, u, top - 0.13, -e), spot(f, u, top - 0.13, e), 0.08, 0.14, m); }
  walk(b, f, -h, h, top, -e, e, m, { hung: false, rails: screen > 0 ? "in" : "both" });
  if (up > 1) rungs(b, { x: f.x + f.tx * h, z: f.z + f.tz * h, tx: -f.nx, tz: -f.nz, nx: f.tx, nz: f.tz }, d.range(-e * 0.5, e * 0.5), y, top + 1, 0.06, m, false);
  if (screen > 0) { const tone = look(d.pick([0xc9cccb, 0xaeb3b4, 0x8c9193, 0xd8d5cc, 0x6f7678]), layer.paint, 0.5), k = Math.round(screen / 0.17), p = Math.max(1, Math.round(w / 1.8)); for (let i = 0; i < k; i++) { const a = top + 0.12 + i * 0.17; b.quad(spot(f, -h, a, e + 0.13), spot(f, h, a, e + 0.13), spot(f, h, a + 0.15, e + 0.03), spot(f, -h, a + 0.15, e + 0.03), tone); b.quad(spot(f, h, a, e + 0.12), spot(f, -h, a, e + 0.12), spot(f, -h, a + 0.15, e + 0.02), spot(f, h, a + 0.15, e + 0.02), { ...tone, cavity: 80 }); } for (let i = 0; i <= p; i++) { const u = -h + w * i / p; b.beam(spot(f, u, top - 0.2, e), spot(f, u, top + screen + 0.12, e), 0.06, 0.08, m); if (i % 2 === 0) b.bar([spot(f, u, top + screen - 0.2, e), spot(f, u, top, e - 1)], 0.02, m, 5); } }
}

/** What a scaffold wraps a wall in. */
const SHEETS = [0xe9ebea, 0xe9ebea, 0xb9c3c9, 0x7f97ad, 0x6d7a70];
/** A scaffold before a wall of width `w`: two rows of poles, planks, crosses, and sheets laced to it above the ground floor. */
export function scaffold(b: Builder, f: Line, w: number, y0: number, y1: number, d: Dice, o: { sheet: number; open: boolean; banner: boolean }) {
  const inner = 0.32, outer = 1.22, n = Math.max(1, Math.round(w / 1.83)), U = (i: number) => w * i / n, L = 1.8, k = Math.max(1, Math.ceil((y1 + 0.9 - y0) / L)), O: V3 = [f.x, 0, f.z], pole = ZINC, plank = look(0x9b9f9f, layer.metal, 0.6, 0.4), top = y0 + k * L;
  for (let i = 0; i <= n; i++) for (const v of [inner, outer]) { b.bar([spot(f, U(i), y0, v), spot(f, U(i), top + (v === outer ? 0.9 : 0), v)], 0.0243, pole, 6); b.slab(O, f.tx, f.tz, U(i) - 0.075, U(i) + 0.075, y0, y0 + 0.012, v - 0.075, v + 0.075, pole, { bevel: 0 }); }
  for (let j = 1; j <= k; j++) {
    const y = y0 + j * L; for (const v of [inner, outer]) b.bar([spot(f, 0, y, v), spot(f, w, y, v)], 0.0215, pole, 5); for (let i = 0; i <= n; i++) b.bar([spot(f, U(i), y, inner), spot(f, U(i), y, outer)], 0.0215, pole, 5);
    b.slab(O, f.tx, f.tz, 0.02, w - 0.02, y + 0.02, y + 0.06, inner + 0.08, inner + 0.56, plank, { bevel: 0.004 }); b.slab(O, f.tx, f.tz, 0.02, w - 0.02, y + 0.02, y + 0.06, inner + 0.59, outer - 0.06, plank, { bevel: 0.004 });
    if (o.open || j === 1) { for (const h of [0.5, 1.0]) b.bar([spot(f, 0, y + h, outer), spot(f, w, y + h, outer)], 0.0215, pole, 5); }
    if (j % 2 === 1) for (let i = (j >> 1) % 3; i < n; i += 3) b.bar([spot(f, U(i), y - L, outer + 0.03), spot(f, U(i + 1), y, outer + 0.03)], 0.0215, pole, 5);
    if (j % 2 === 0) for (let i = 1; i < n; i += 2) b.bar([spot(f, U(i), y - 0.2, inner), spot(f, U(i), y - 0.2, 0)], 0.015, pole, 5);
  }
  if (o.open) return;
  // Sheets of a bay by three storeys, slack between their eyes.
  const tone = look(o.sheet, layer.sheet, 0.85), from = y0 + L * Math.min(2, k - 1), rows = Math.max(1, Math.round((top + 0.9 - from) / 5.1)), H = (top + 0.9 - from) / rows;
  for (let r = 0; r < rows; r++) for (let i = 0; i < n; i++) {
    const a = U(i) + 0.012, e = U(i + 1) - 0.012, s = from + r * H + 0.01, t = s + H - 0.02, X = 4, Z = 6, sag = d.range(0.02, 0.06), P = (p: number, q: number): V3 => spot(f, a + (e - a) * p / X, s + (t - s) * q / Z, outer + 0.045 - Math.sin(p / X * Math.PI) * sag * (0.5 + 0.5 * Math.abs(Math.sin(q * 1.7 + i))));
    const id: number[] = []; for (const side of [1, -1]) { id.length = 0; for (let q = 0; q <= Z; q++) for (let p = 0; p <= X; p++) { const g = P(p, q), h1 = P(Math.min(X, p + 1), q), h0 = P(Math.max(0, p - 1), q), bend = ((h1[0] - h0[0]) * f.nx + (h1[2] - h0[2]) * f.nz) / ((e - a) * (Math.min(X, p + 1) - Math.max(0, p - 1)) / X); const nx = f.nx - f.tx * bend, nz = f.nz - f.tz * bend, l = Math.hypot(nx, nz); id.push(b.vertex(g[0] - f.nx * 0.002 * (1 - side), g[1], g[2] - f.nz * 0.002 * (1 - side), nx / l * side, 0, nz / l * side, tone, p === 0 || p === X ? 70 : 10)); } for (let q = 0; q < Z; q++) for (let p = 0; p < X; p++) { const v = q * (X + 1) + p, [A, B, C, D] = [id[v], id[v + 1], id[v + X + 2], id[v + X + 1]]; if (side > 0) { b.tri(A, B, C); b.tri(A, C, D); } else { b.tri(A, C, B); b.tri(A, D, C); } } }
  }
  if (o.banner && w > 5 && k > 3) { const W = Math.min(w * 0.62, 6.5), v = from + 1.1, p = { o: spot(f, w / 2, 0, outer + 0.075), tx: f.tx, tz: f.tz, nx: f.nx, nz: f.nz }, green = look(0x1c8a4e, layer.paint, 0.6); b.slab(O, f.tx, f.tz, w / 2 - W / 2, w / 2 + W / 2, v - 0.55, v + 0.55, outer + 0.055, outer + 0.07, look(0xf3f3ee, layer.paint, 0.6), { bevel: 0.004 }); write(b, p, "安全", -W * 0.29, v, W * 0.34, 0.78, { font: 3, look: green, raise: 0.003 }); write(b, p, "第一", W * 0.29, v, W * 0.34, 0.78, { font: 3, look: green, raise: 0.003 }); for (const [a, c] of [[0.1, 0.34], [0.34, 0.1]]) b.slab(O, f.tx, f.tz, w / 2 - a, w / 2 + a, v - c, v + c, outer + 0.07, outer + 0.074, green, { bevel: 0, skip: "b" }); }
}
/** The white fence of a site at the pavement, with its gate. */
export function hoard(b: Builder, f: Line, u0: number, u1: number, y: number, w: number, high = 3) {
  const n = Math.max(1, Math.round((u1 - u0) / 0.5)), s = (u1 - u0) / n, O: V3 = [f.x, 0, f.z]; for (let i = 0; i < n; i++) { const a = u0 + i * s; b.slab(O, f.tx, f.tz, a + 0.004, a + s - 0.004, y, y + high, w - 0.03, w, WHITE, { bevel: 0.006 }); b.slab(O, f.tx, f.tz, a + s * 0.3, a + s * 0.7, y + 0.05, y + high - 0.05, w, w + 0.018, WHITE, { bevel: 0.008, skip: "b" }); }
  b.slab(O, f.tx, f.tz, u0, u1, y + high, y + high + 0.05, w - 0.05, w + 0.03, ZINC, { bevel: 0.006 }); b.slab(O, f.tx, f.tz, u0, u1, y - 0.05, y + 0.1, w - 0.02, w + 0.022, ZINC, { bevel: 0.006 });
}
