// Walls that hold the ground where it rises in a step. Their courses lie level, one over the other, along the lines of equal height of
// the ground: each stone or block a shape of its own, a coping where the wall ends, which goes down with the street in steps, pipes that
// let the water out of the ground behind, and the marks that it leaves.
import { layer } from "../layers.ts";
import { fraction, look, type Builder, type Look, type V3 } from "./build.ts";
import { coated, uneven } from "./craft.ts";
import { CELL, Dice, GREEN, LOT, PARK, ROAD, WALK, type City } from "./data.ts";
import { CLIFF } from "./stairs.ts";

type Pt = [number, number];
const RAILS = [look(0x4a5a4e, layer.paint, 0.5), look(0xc9ccc8, layer.paint, 0.45), look(0x5a4a3c, layer.paint, 0.5), look(0x8f9698, layer.metal, 0.4, 0.6)];
const COPING = look(0xa5a196, layer.concreteWorn, 0.92), PIPE = look(0x8f9290, layer.paint, 0.6), DEEP: Look = { ...look(0x161513, layer.concreteWorn, 1), cavity: 220 }, MOSS: [number, number, number] = [74, 80, 56];
const MORTAR: Look = { ...look(0x7b766b, layer.concreteWorn, 1), cavity: 70 };
/** What stands behind the joints. */
export const BEHIND: Look = { ...look(0x5a5240, layer.soil, 1), cavity: 90 };
type Kind = { /** Height of a course, length of what is in it, how much each differs. */ h: number; w: number; vary: number; looks: Look[]; tone: number; /** How far a face stands out, how much it is cut round, half a joint. */ out: number; cut: number; joint: number; /** How far the middle of a face stands before its rim. */ belly: number };
/** Where a course begins: field stones were laid as they came. */
const rise = (k: Kind, r: number) => (r + (k.vary > 0.1 ? 0.34 * fraction(Math.sin(r * 12.9) * 437.5) : 0)) * k.h, middle = (k: Kind, r: number) => (rise(k, r) + rise(k, r + 1)) / 2;
const KINDS: [share: number, Kind][] = [
  // Split blocks as they are made since the fifties; field stones, no two alike; concrete as the boards left it.
  [0.45, { h: 0.36, w: 0.5, vary: 0.03, looks: [look(0x99968d, layer.granite, 0.95), look(0x918f88, layer.granite, 0.95)], tone: 0.07, out: 0.03, cut: 0.018, joint: 0.005, belly: 0.014 }],
  [0.3, { h: 0.42, w: 0.58, vary: 0.32, looks: [0x86827a, 0x7a766e, 0x918c82, 0x7d776a, 0x8a8375].map(c => look(c, layer.granite, 0.95)), tone: 0.13, out: 0.03, cut: 0.024, joint: 0.006, belly: 0.03 }],
  [0.25, { h: 0.6, w: 1.8, vary: 0, looks: [look(0xa3a098, layer.concrete, 0.93)], tone: 0.035, out: 0.03, cut: 0.007, joint: 0.004, belly: 0 }],
];
const lerp = (a: V3, c: V3, f: number): V3 => [a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f, a[2] + (c[2] - a[2]) * f], along = (a: V3, n: V3, d: number): V3 => [a[0] + n[0] * d, a[1] + n[1] * d, a[2] + n[2] * d];
/** Which way four corners face, counter-clockwise seen from the front. */
const facing = ([a, c, d, e]: V3[]): V3 => { const u = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], v = [e[0] - c[0], e[1] - c[1], e[2] - c[2]], n: V3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1; return [n[0] / l, n[1] / l, n[2] / l]; };

/** One stone of a wall between four corners, counter-clockwise from its lower left: cut off round its rim, its middle broken by hand. */
export function block(b: Builder, at: V3[], o: { out: number; cut: number; joint: number; belly?: number; /** A little out of true, by the corner. */ off?: () => number; /** What the joints are filled with, if they are. */ fill?: Look }, m: Look) {
  const n = facing(at), wide = Math.max(0.02, (Math.hypot(at[1][0] - at[0][0], at[1][2] - at[0][2]) + Math.hypot(at[2][0] - at[3][0], at[2][2] - at[3][2])) / 2), tall = Math.max(0.02, (Math.hypot(...at[3].map((v, k) => v - at[0][k])) + Math.hypot(...at[2].map((v, k) => v - at[1][k]))) / 2);
  const cut = Math.min(o.cut, wide * 0.25, tall * 0.25), P = (u: number, v: number): V3 => lerp(lerp(at[0], at[1], u), lerp(at[3], at[2], u), v), rim = (d: number, w: number, off?: () => number) => ([[0, 0], [1, 0], [1, 1], [0, 1]] as const).map(([u, v]) => along(P(u ? 1 - d / wide : d / wide, v ? 1 - d / tall : d / tall), n, w + (off?.() ?? 0)));
  if (o.fill) { const f = at.map(p => along(p, n, 0.004)); b.quad(f[0], f[1], f[2], f[3], o.fill); }
  const low = rim(o.joint, o.fill ? 0 : -0.04), high = rim(o.joint + cut, o.out, o.off); for (let q = 0; q < 4; q++) { const r = (q + 1) % 4; b.quad(low[q], low[r], high[r], high[q], { ...m, edge: 0 }, 80); }
  if (!o.belly) { b.quad(high[0], high[1], high[2], high[3], m); return; }
  const mid = along(P(0.5 + (o.off?.() ?? 0) * 16, 0.5 + (o.off?.() ?? 0) * 16), n, o.out + o.belly); for (let q = 0; q < 4; q++) { const r = (q + 1) % 4, f = facing([high[q], high[r], mid, mid]).map((v, k) => v * 0.45 + n[k] * 0.55), l = Math.hypot(...f), i = [high[q], high[r], mid].map(p => b.vertex(...p, f[0] / l, f[1] / l, f[2] / l, m)); b.tri(i[0], i[1], i[2]); }
}
/** The railing that a stretch of water front or wall gets: the same along a quarter. */
export function railing(b: Builder, a: V3, c: V3) {
  const l = Math.hypot(c[0] - a[0], c[2] - a[2]); if (l < 0.05) return; const q = (k: number, m: number, s: number) => fraction(Math.sin(Math.floor(b.ox / 256) * k + Math.floor(b.oz / 256) * m) * s), paint = RAILS[Math.floor(q(6.1, 2.9, 611.3) * RAILS.length)], bars = q(3.1, 7.7, 811.3) < 0.55;
  const P = (f: number, v: number): V3 => [a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f + v, a[2] + (c[2] - a[2]) * f], n = Math.max(1, Math.round(l / 1.9)), H = 1.1;
  for (let i = 0; i < n; i++) b.bar([P(i / n, -0.05), P(i / n, H - 0.02)], 0.032, paint, 8); b.bar([P(0, H), P(1, H)], 0.034, paint, 8);
  if (bars) { b.bar([P(0, 0.12), P(1, 0.12)], 0.016, paint, 6); b.bar([P(0, H - 0.12), P(1, H - 0.12)], 0.016, paint, 6); const k = Math.max(1, Math.round(l / 0.13)); for (let i = 0; i < k; i++) b.bar([P((i + 0.5) / k, 0.12), P((i + 0.5) / k, H - 0.12)], 0.008, paint, 5); } else for (const v of [0.25, 0.5, 0.75]) b.bar([P(0, v), P(1, v)], 0.018, paint, 6);
}

/** Steeper than this the ground does not stand by itself. */
export const STEEP = 0.8, /** The same where it is planted. */ ROOTED = 1;
const G = 0.5, MARGIN = 3;
/** A line of equal height through the squares of a cell, from left to right for who stands below it: places, the way up, the length up to each. */
type Line = { p: Pt[]; up: Pt[]; s: number[] };
/** The walls of a cell; `lift`: how high the lots lie over the survey's ground. */
export function walls(b: Builder, city: City, lift: number) {
  const x0 = b.ox - MARGIN * G, z0 = b.oz - MARGIN * G, N = CELL / G + MARGIN * 2, here: boolean[] = []; let any = false;
  // The survey's squares that have a step in them.
  for (let j = 0; j < N; j += 4) for (let i = 0; i < N; i += 4) any = (here[(j >> 2) * 64 + (i >> 2)] = [[0, 0], [4, 0], [0, 4], [4, 4]].some(([u, v]) => city.stepped(x0 + (i + u) * G, z0 + (j + v) * G))) || any;
  if (!any) return;
  const height = (x: number, z: number) => city.ground(x, z) + lift, Y = new Float64Array((N + 1) ** 2).fill(NaN), at = (i: number, j: number) => { const o = j * (N + 1) + i; let y = Y[o]; if (y !== y) y = Y[o] = height(x0 + i * G, z0 + j * G); return y; };
  const slope = (x: number, z: number): [number, number, number] => { const e = 0.2, u = (height(x + e, z) - height(x - e, z)) / e / 2, v = (height(x, z + e) - height(x, z - e)) / e / 2; return [u, v, Math.hypot(u, v)]; };
  const zone = (x: number, z: number) => { let r = fraction(Math.sin(Math.floor(x / 128) * 5.3 + Math.floor(z / 128) * 8.7) * 713.1); for (const [share, k] of KINDS) if ((r -= share) < 0) return k; return KINDS[0][1]; }, K = zone(b.ox + 32, b.oz + 32);
  /** Whether a wall stands at a place on its face. */
  const held = (x: number, z: number) => { const k = city.kindAt(x, z); return (k === LOT || k === PARK || k === GREEN || k === WALK) && slope(x, z)[2] >= (k === WALK ? CLIFF : k === GREEN ? ROOTED : STEEP); };
  // Lines through the squares, by the course whose middle they are.
  const cuts = new Map<number, [string, string, boolean][]>(), points = new Map<string, Pt>();
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (!here[(j >> 2) * 64 + (i >> 2)]) continue; const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], lo = Math.min(...q), hi = Math.max(...q); if (hi - lo < G * 0.5) continue;
    for (let r = Math.floor(lo / K.h) - 1; middle(K, r) < hi; r++) {
      const y = middle(K, r), C: Pt[] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], into: string[] = [], out: string[] = []; if (y <= lo) continue;
      for (let e = 0; e < 4; e++) { const a = q[e], c = q[(e + 1) % 4]; if (a >= y === c >= y) continue; const [A, B] = [C[e], C[(e + 1) % 4]], f = (y - a) / (c - a), k = `${r}:${A[0] + B[0]},${A[1] + B[1]}`; points.set(k, [x0 + (A[0] + (B[0] - A[0]) * f) * G, z0 + (A[1] + (B[1] - A[1]) * f) * G]); (a >= y ? out : into).push(k); }
      // Round a square in this order a line that goes from where the ground rises to where it falls has the higher ground on its left.
      const inner = i >= MARGIN && j >= MARGIN && i < N - MARGIN && j < N - MARGIN; let l = cuts.get(r); if (!l) cuts.set(r, l = []); for (let k = 0; k < into.length; k++) l.push([into[k], out[k], inner]);
    }
  }
  const rows = new Map<number, { all: Set<string>; lines: Line[] }>(), key = (x: number, z: number) => `${Math.floor(x / 0.4)},${Math.floor(z / 0.4)}`;
  for (const [r, list] of cuts) {
    const next = new Map(list.map(c => [c[0], c])), last = new Set(list.map(c => c[1])), seen = new Set<string>(), row = { all: new Set<string>(), lines: [] as Line[] }; rows.set(r, row);
    const follow = (from: string) => {
      const keys: string[] = [from], inner: boolean[] = []; let k = from; for (let c = next.get(k); c && !seen.has(k); c = next.get(k)) { seen.add(k); keys.push(c[1]); inner.push(c[2]); k = c[1]; } if (keys.length < 2) return;
      const p = keys.map(q => points.get(q)!), ok = p.map(q => held(...q)); for (let i = 1; i + 1 < ok.length; i++) if (!ok[i] && ok[i - 1] && ok[i + 1]) ok[i] = true;
      const up = p.map(([x, z]): Pt => { const [u, v, l] = slope(x, z); return [u / (l || 1), v / (l || 1)]; });
      // Stretches of it, those that end in this cell too short for a stone left out; and of those what lies in this cell.
      for (let i = 0; i < p.length;) { if (!ok[i]) { i++; continue; } let e = i; while (e + 1 < p.length && ok[e + 1]) e++; let l = 0; for (let k = i; k < e; k++) l += Math.hypot(p[k + 1][0] - p[k][0], p[k + 1][1] - p[k][1]); if (l > 0.7) { for (let k = i; k <= e; k++) { row.all.add(key(...p[k])); if (k < e) row.all.add(key((p[k][0] + p[k + 1][0]) / 2, (p[k][1] + p[k + 1][1]) / 2)); } for (let k = i; k < e;) { if (!inner[k]) { k++; continue; } let t = k; while (t < e && inner[t]) t++; row.lines.push(smooth(p.slice(k, t + 1), up.slice(k, t + 1))); k = t; } } i = e + 1; }
    };
    for (const c of list) if (!last.has(c[0])) follow(c[0]); for (const c of list) if (!seen.has(c[0])) follow(c[0]);
  }
  /** Whether a course goes on near a place: over the last, or under the first of a wall. */
  const near = (r: number, x: number, z: number) => { const a = rows.get(r)?.all; if (a) for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) if (a.has(key(x + u * 0.4, z + v * 0.4))) return true; return false; };
  for (const [r, { lines }] of rows) for (const line of lines) {
    const L = line.s.at(-1)!, d = new Dice(Math.round(line.p[0][0] * 20), Math.round(line.p[0][1] * 20), r, 227), y0 = rise(K, r), y1 = rise(K, r + 1), H = y1 - y0; if (L < 0.05) continue;
    // Where the wall turns there is a joint. Between those blocks lie over the joints of the course below, but for the ones at the ends.
    const turns = [0, ...corners(line), L], marks = [0]; for (let q = 0; q + 1 < turns.length; q++) { const from = turns[q], l = turns[q + 1] - from, n = Math.max(1, Math.round(l / K.w)), half = r & 1 && n > 1 ? 1 : 0; for (let i = 1; i < n + half; i++) marks.push((from + l * (half ? (i - 0.5) / n : (i + d.range(-K.vary, K.vary)) / n)) / L); marks.push(turns[q + 1] / L); }
    const joints = marks.map((f, i) => {
      const tilt = i && i < marks.length - 1 ? K.vary * 0.2 : 0, [p, u] = place(line, f * L), steep = Math.max(STEEP, slope(...p)[2]);
      const walk = (s: number) => { const most = H / 2 / STEEP * 1.25; let a = 0, c = most; if ((height(p[0] + u[0] * most * s, p[1] + u[1] * most * s) - (s > 0 ? y1 : y0)) * s < 0) return H / 2 / steep; for (let k = 0; k < 9; k++) { const m = (a + c) / 2; if ((height(p[0] + u[0] * m * s, p[1] + u[1] * m * s) - (s > 0 ? y1 : y0)) * s < 0) a = m; else c = m; } return c; };
      const t0 = walk(-1), t1 = walk(1), e0 = d.range(-tilt, tilt), e1 = d.range(-tilt, tilt); return { p, u, low: [p[0] - u[0] * t0 - u[1] * e0, y0, p[1] - u[1] * t0 + u[0] * e0] as V3, high: [p[0] + u[0] * t1 - u[1] * e1, y1, p[1] + u[1] * t1 + u[0] * e1] as V3 };
    });
    // The first course goes on into the ground, however that comes to meet it.
    const under = joints.map(({ low, high }) => { const k = Math.min(1.6, K.h / H); return [low[0] - (high[0] - low[0]) * k, low[1] - H * k, low[2] - (high[2] - low[2]) * k] as V3; });
    const fill = coated(MORTAR, d.range(0.85, 1.05)), off = K.belly ? () => d.range(-0.012, 0.012) : undefined, crest: boolean[] = [];
    for (let i = 0; i + 1 < joints.length; i++) {
      const A = joints[i], B = joints[i + 1], x = (A.p[0] + B.p[0]) / 2, z = (A.p[1] + B.p[1]) / 2, u: Pt = [(A.u[0] + B.u[0]) / 2, (A.u[1] + B.u[1]) / 2], gone = city.buildingAt(x, z); crest.push(false); if (gone) continue;
      const foot = !near(r - 1, A.low[0] / 2 + B.low[0] / 2 - u[0] * 0.15, A.low[2] / 2 + B.low[2] / 2 - u[1] * 0.15), top = !near(r + 1, A.high[0] / 2 + B.high[0] / 2 + u[0] * 0.15, A.high[2] / 2 + B.high[2] / 2 + u[1] * 0.15); crest[i] = top;
      // Rain runs down in streaks, which are the same for all courses; the foot stays damp, and green in the shade.
      const calm = K.belly ? 1 : 0.45, run = uneven(x * 0.9, 3, z * 0.9, 0.34 * calm), spot = uneven(x * 0.4, y0 * 0.5, z * 0.4, 0.16 * calm), wet = foot ? 0.24 : near(r - 2, x - u[0] * 0.5, z - u[1] * 0.5) ? 0 : 0.12, m = coated(d.pick(K.looks), (1 + d.range(-K.tone, K.tone)) * Math.min(1.08, 0.5 + run * 0.5) * spot * (1 - wet), wet * 0.6, MOSS, Math.min(0.55, wet * 1.3 + 0.7 * Math.max(0, 1 - run)));
      const at = [A.low, B.low, B.high, A.high]; block(b, at, { ...K, off, fill }, { ...m, edge: 50 }); if (foot) block(b, [under[i], under[i + 1], B.low, A.low], { ...K, off, fill }, coated(m, 0.9, 0.12));
      // Pipes, every few steps in every third course; and of concrete, the holes of the ties that held its boards.
      const n = facing(at), l = Math.hypot(B.p[0] - A.p[0], B.p[1] - A.p[1]); if (!top && r % 3 === 0 && fraction((i * K.w + (r % 2) * 1.2) / 2.4) < K.w / 2.4) { const c = along(lerp(lerp(A.low, B.low, 0.5), lerp(A.high, B.high, 0.5), 0.35), n, K.out + K.belly * 0.5); hole(b, c, n, 0.034, 0.055, PIPE, DEEP); }
      if (!K.belly && l > 1) for (const f of [0.17, 0.83]) for (const v of [0.22, 0.78]) hole(b, along(lerp(lerp(A.low, B.low, f), lerp(A.high, B.high, f), v), n, K.out), n, 0.016, 0.0015, m, DEEP);
      // Weeds: out of a joint, along the foot, and over the top.
      const weed = (at: V3, s: number) => { const g = Math.round(200 + 50 * d.next()); b.put("leaf.weed.thin", at[0], at[1], at[2], d.range(0, 6.28), { sx: s, sz: s, sy: s * d.range(0.8, 1.3), tint: g << 16 | g << 8 | Math.round(g * 0.88) }); };
      if (foot && d.chance(0.3)) { const q: Pt = [A.low[0] - u[0] * 0.12, A.low[2] - u[1] * 0.12]; if (city.kindAt(...q) === LOT) weed([q[0], height(...q) - 0.02, q[1]], d.range(0.3, 0.6)); } if (top && d.chance(0.35)) { const q: Pt = [B.high[0] + u[0] * 0.42, B.high[2] + u[1] * 0.42]; if (!city.buildingAt(...q)) weed([q[0], height(...q) - 0.02, q[1]], d.range(0.4, 0.8)); } if (!foot && !top && d.chance(0.015)) weed(along(A.high, n, 0), d.range(0.2, 0.32));
    }
    // Where no other course stands on it: the side of its last stone, and a coping, level, a hand proud of it.
    for (let i = 0; i < crest.length;) {
      if (!crest[i]) { i++; continue; } let e = i; while (crest[e + 1]) e++; const T = 0.13, D = 0.34, proud = K.out + K.belly * 0.6 + 0.03, P = (k: number, w: number, y: number): V3 => { const j = joints[k]; return [j.high[0] + j.u[0] * w, j.high[1] + y, j.high[2] + j.u[1] * w]; };
      for (let k = i; k <= e; k++) {
        const c = 0.012, m = coated(COPING, 0.93 + 0.12 * uneven(joints[k].p[0], 5, joints[k].p[1], 0.5), 0.05), w: Look = { ...m, edge: 150 };
        b.quad(P(k, -proud, 0), P(k + 1, -proud, 0), P(k + 1, -proud, T - c), P(k, -proud, T - c), m); b.quad(P(k, -proud, T - c), P(k + 1, -proud, T - c), P(k + 1, -proud + c, T), P(k, -proud + c, T), w); b.quad(P(k, -proud + c, T), P(k + 1, -proud + c, T), P(k + 1, D, T), P(k, D, T), m);
        b.quad(P(k + 1, D, -K.h), P(k, D, -K.h), P(k, D, T), P(k + 1, D, T), m); b.quad(P(k, 0.02, 0), P(k + 1, 0.02, 0), P(k + 1, -proud, 0), P(k, -proud, 0), { ...m, cavity: 170 });
      }
      for (const [k, s] of [[i, 1], [e + 1, -1]] as const) { const c = [P(k, D, -K.h), P(k, -proud, -K.h * 0.02), P(k, -proud, T), P(k, D, T)], side = [P(k, D, -K.h), [joints[k].low[0] - joints[k].u[0] * K.out, y0, joints[k].low[2] - joints[k].u[1] * K.out] as V3, P(k, -K.out, 0), P(k, D, 0)]; for (const q of [c, side]) if (s > 0) b.quad(q[0], q[1], q[2], q[3], COPING); else b.quad(q[1], q[0], q[3], q[2], COPING); }
      // Who stands up there does not fall: where it is as high as a man, and people get to its edge.
      const mid = joints[(i + e + 1) >> 1], deep = [0.6, 1.2, 1.8, 2.4, 3, 4].reduce((m, w) => Math.min(m, height(mid.p[0] - mid.u[0] * w, mid.p[1] - mid.u[1] * w)), y1), back = [0.5, 1.2].map((w): Pt => [mid.high[0] + mid.u[0] * w, mid.high[2] + mid.u[1] * w]);
      if (y1 - deep > 1.4 && Math.hypot(joints[e + 1].p[0] - joints[i].p[0], joints[e + 1].p[1] - joints[i].p[1]) > 2.6 && back.every(q => !city.buildingAt(...q) && [LOT, PARK, ROAD, WALK].includes(city.kindAt(...q)) && height(...q) > y1 - 0.75 && height(...q) < y1 + 0.35)) { const w = 0.12; for (let k = i; k <= e;) { let t = k + 1; while (t <= e && Math.hypot(joints[t].p[0] - joints[k].p[0], joints[t].p[1] - joints[k].p[1]) < 1.7) t++; railing(b, P(k, w, T), P(t, w, T)); b.fences.push([joints[k].high[0], joints[k].high[2], joints[t].high[0], joints[t].high[2]]); k = t; } b.bar([P(e + 1, w, T - 0.05), P(e + 1, w, T + 1.08)], 0.032, RAILS[Math.floor(fraction(Math.sin(Math.floor(b.ox / 256) * 6.1 + Math.floor(b.oz / 256) * 2.9) * 611.3) * RAILS.length)], 8); }
      i = e + 1;
    }
  }
}
/** The end of a pipe, or a hole, on a face: a short collar round a dark middle. */
function hole(b: Builder, c: V3, n: V3, r: number, out: number, m: Look, dark: Look) {
  const l = Math.hypot(n[0], n[2]) || 1, u: V3 = [n[2] / l, 0, -n[0] / l], v: V3 = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]], S = 8, ring = (r: number, w: number) => Array.from({ length: S }, (_, i): V3 => { const a = i / S * 2 * Math.PI, x = Math.cos(a) * r, y = Math.sin(a) * r; return [0, 1, 2].map(k => c[k] + u[k] * x + v[k] * y + n[k] * w) as V3; });
  const face = (p: V3[], m: Look) => { const o = b.vertex(...along(c, n, out), ...n, m), i = p.map(q => b.vertex(...q, ...n, m)); for (let k = 0; k < S; k++) b.tri(o, i[k], i[(k + 1) % S]); };
  if (out < 0.01) { face(ring(r, out), dark); return; }
  const a = ring(r, -0.03), e = ring(r, out), f = ring(r * 0.82, out); for (let k = 0; k < S; k++) { const j = (k + 1) % S; b.quad(a[k], a[j], e[j], e[k], m); b.quad(e[k], e[j], f[j], f[k], m); } face(f, dark);
}
/** Where a line turns by more than a few hands' breadths of a curve would: the middle of each such place. */
function corners({ up, s }: Line): number[] {
  const out: number[] = [], W = 0.55, bend = s.map((v, i) => { let a = i, c = i; while (a > 0 && v - s[a] < W) a--; while (c < s.length - 1 && s[c] - v < W) c++; return Math.acos(Math.min(1, up[a][0] * up[c][0] + up[a][1] * up[c][1])); });
  for (let i = 1; i + 1 < s.length; i++) if (bend[i] > 0.42 && s[i] > 0.4 && s[s.length - 1] - s[i] > 0.4 && (!out.length || s[i] - out[out.length - 1] > 0.5) && bend.every((v, k) => Math.abs(s[k] - s[i]) > W || v < bend[i] || (v === bend[i] && k >= i))) out.push(s[i]);
  return out;
}
/** The line without the corners of the squares that it was found in; its ends stay, for the cell beside this one. */
function smooth(p: Pt[], up: Pt[]): Line {
  for (let t = 0; t < 5; t++) { const q = p.map((v, i): Pt => i && i < p.length - 1 ? [(p[i - 1][0] + v[0] * 2 + p[i + 1][0]) / 4, (p[i - 1][1] + v[1] * 2 + p[i + 1][1]) / 4] : v), n = up.map((v, i): Pt => { if (!i || i === up.length - 1) return v; const x = up[i - 1][0] + v[0] * 2 + up[i + 1][0], z = up[i - 1][1] + v[1] * 2 + up[i + 1][1], l = Math.hypot(x, z) || 1; return [x / l, z / l]; }); if (t < 2) p = q; up = n; }
  const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return { p, up, s };
}
function place({ p, up, s }: Line, at: number): [Pt, Pt] {
  let i = 0; while (i + 2 < s.length && s[i + 1] < at) i++; const f = Math.min(1, Math.max(0, (at - s[i]) / (s[i + 1] - s[i] || 1))), x = up[i][0] + (up[i + 1][0] - up[i][0]) * f, z = up[i][1] + (up[i + 1][1] - up[i][1]) * f, l = Math.hypot(x, z) || 1; return [[p[i][0] + (p[i + 1][0] - p[i][0]) * f, p[i][1] + (p[i + 1][1] - p[i][1]) * f], [x / l, z / l]];
}
