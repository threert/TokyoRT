// What everybody knows Tokyo by and no survey of buildings shows: Tokyo Tower and Skytree as the lattices they are, and
// Rainbow Bridge. Sizes are those of the real ones, the lattice in between is simpler.
import { FLOOD, GLASS, layer } from "../layers.ts";
import { look, type Builder, type Look, type V3 } from "./build.ts";
import type { Building, City } from "./data.ts";

type Here = (x: number, z: number) => boolean;
/** `coarse`: seen from half a kilometre on. */
type Mark = { name: string; x: number; z: number; /** Metres in which no other building stands that is taller than `low`. */ clear: number; low: number; reach: number; build(s: Struts, city: City, coarse: boolean): void };

const flood = (hex: number, light: number): Look => look(hex, FLOOD, 0.55, light);
const ORANGE = flood(0xc9421c, 0.36), WHITE = flood(0xe6e2da, 0.34), STEEL = flood(0xd4dde2, 0.27), SKY = flood(0xb9d2ea, 0.42), PALE = flood(0xe2e6e8, 0.3), PANE: Look = look(0x20282c, GLASS, 0.1, 0.4), DARK = look(0x3a3f42, layer.paint, 0.6);
const lerp = (t: readonly (readonly [number, number])[], y: number) => { for (let i = 1; i < t.length; i++) if (y <= t[i][0]) { const [a, p] = t[i - 1], [b, q] = t[i], k = Math.max(0, (y - a) / (b - a)); return p + (q - p) * k; } return t[t.length - 1][1]; };

/** Bars from place to place, each in the tile where its middle is. */
class Struts {
  private readonly b: Builder; private readonly here: Here; private readonly o: V3; private readonly fat: number;
  constructor(b: Builder, here: Here, o: V3, fat: number) { this.b = b; this.here = here; this.o = o; this.fat = fat; }
  /** `n` sides, round if there are more than five. */
  bar(p: V3, q: V3, w: number, m: Look, n = 4, w2 = w) {
    const { b, o } = this, P: V3 = [p[0] + o[0], p[1] + o[1], p[2] + o[2]], Q: V3 = [q[0] + o[0], q[1] + o[1], q[2] + o[2]]; if (!this.here((P[0] + Q[0]) / 2, (P[2] + Q[2]) / 2)) return;
    const l = Math.hypot(Q[0] - P[0], Q[1] - P[1], Q[2] - P[2]); if (l < 0.05) return; const d: V3 = [(Q[0] - P[0]) / l, (Q[1] - P[1]) / l, (Q[2] - P[2]) / l], up: V3 = Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], s = unit(cross(d, up)), t = cross(s, d), r = Math.max(w, this.fat) / 2, r2 = Math.max(w2, this.fat) / 2, turn = n === 4 ? Math.PI / 4 : 0, k = n === 4 ? Math.SQRT2 : 1;
    const at = (c: V3, a: number, R: number): V3 => [c[0] + (s[0] * Math.cos(a) + t[0] * Math.sin(a)) * R * k, c[1] + (s[1] * Math.cos(a) + t[1] * Math.sin(a)) * R * k, c[2] + (s[2] * Math.cos(a) + t[2] * Math.sin(a)) * R * k];
    if (n < 6) { for (let i = 0; i < n; i++) { const a = turn + i / n * 6.283185, e = turn + (i + 1) / n * 6.283185; b.quad(at(P, e, r), at(P, a, r), at(Q, a, r2), at(Q, e, r2), m); } return; }
    const v = (c: V3, a: number, R: number) => b.vertex(...at(c, a, R), s[0] * Math.cos(a) + t[0] * Math.sin(a), s[1] * Math.cos(a) + t[1] * Math.sin(a), s[2] * Math.cos(a) + t[2] * Math.sin(a), m), A = [], B = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283185; A.push(v(P, a, r)); B.push(v(Q, a, r2)); }
    for (let i = 0; i < n; i++) { const e = (i + 1) % n; b.tri(A[e], A[i], B[i]); b.tri(A[e], B[i], B[e]); }
  }
  /** A crossed panel between two uprights. */
  cross(a0: V3, a1: V3, b0: V3, b1: V3, w: number, m: Look) { this.bar(a0, b1, w, m); this.bar(b0, a1, w, m); }
  /** Rings of `n` corners, one over the other: each the radius, the height and what the wall up to the next is made of. */
  lathe(n: number, turn: number, rings: readonly (readonly [number, number, Look])[]) {
    const { b, o } = this; if (!this.here(o[0], o[2])) return; const at = (i: number, r: number, y: number): V3 => { const a = turn + i / n * 6.283185, k = r / Math.cos(Math.PI / n); return [o[0] + Math.cos(a) * k, o[1] + y, o[2] + Math.sin(a) * k]; };
    for (let j = 0; j + 1 < rings.length; j++) for (let i = 0; i < n; i++) { const [r, y, m] = rings[j], [R, Y] = rings[j + 1]; b.quad(at(i + 1, r, y), at(i, r, y), at(i, R, Y), at(i + 1, R, Y), m); }
  }
}
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

function tokyoTower(s: Struts, _: City, coarse: boolean) {
  // Half of its width at each height; the legs are lattices of their own up to where they meet.
  const wide = [[0, 42], [12, 36], [28, 29], [45, 23.5], [62, 19], [80, 15.4], [100, 12.4], [122, 10], [145, 8.4], [170, 7], [200, 5.5], [250, 3.4], [262, 2.1]] as const, leg = [[0, 10.5], [45, 8.6], [80, 6.6], [122, 4.6], [145, 3.8], [250, 1.6]] as const, turn = 0.46;
  const paint = (y: number) => (y > 88 && y < 112) || (y > 176 && y < 194) || (y > 212 && y < 229) || (y > 262 && y < 276) || (y > 290 && y < 304) ? WHITE : ORANGE, c = Math.cos(turn), n = Math.sin(turn), P = (u: number, y: number, v: number): V3 => [u * c - v * n, y, u * n + v * c];
  const levels = [0]; for (let y = 0; y < 250;) { y = Math.min(250, y + Math.max(coarse ? 7 : 4.4, lerp(wide, y) * (coarse ? 0.62 : 0.4))); if (250 - y < 3) y = 250; levels.push(y); }
  for (let i = 0; i + 1 < levels.length; i++) {
    const y = levels[i], Y = levels[i + 1], w = lerp(wide, y), W = lerp(wide, Y), t = lerp(leg, y), T = lerp(leg, Y), m = paint((y + Y) / 2), big = 1.15 - y / 330, thin = Math.max(0.16, 0.42 - y / 900);
    for (const a of [1, -1]) for (const e of [1, -1]) {
      const at = (h: number, r: number, k: number, p: number, q: number): V3 => P(a * (r - (p ? k : 0)), h, e * (r - (q ? k : 0))), corners = y < 100 ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[0, 0], [1, 0], [0, 1]];
      for (const [p, q] of corners) s.bar(at(y, w, t, p, q), at(Y, W, T, p, q), p || q ? big * 0.62 : big, m);
      for (let k = 0; k < corners.length; k++) { const [p, q] = corners[k], [p2, q2] = corners[(k + 1) % corners.length]; if (corners.length === 3 && k === 1) continue; s.cross(at(y, w, t, p, q), at(Y, W, T, p, q), at(y, w, t, p2, q2), at(Y, W, T, p2, q2), thin, m); s.bar(at(Y, W, T, p, q), at(Y, W, T, p2, q2), thin, m); }
    }
    // Between the legs: nothing below, an arch, and then crosses all the way up.
    for (let f = 0; f < 4; f++) {
      const side = (u: number, h: number, r: number): V3 => f === 0 ? P(u, h, r) : f === 1 ? P(r, h, -u) : f === 2 ? P(-u, h, -r) : P(-r, h, u), g = w - t, G = W - T; if (y < 44) continue;
      s.bar(side(-G, Y, W), side(G, Y, W), thin * 1.2, m); const half = y > 128; if (half) { s.cross(side(-g, y, w), side(-G, Y, W), side(g, y, w), side(G, Y, W), thin, m); continue; }
      s.bar(side(0, y, w), side(0, Y, W), thin * 1.2, m); s.cross(side(-g, y, w), side(-G, Y, W), side(0, y, w), side(0, Y, W), thin, m); s.cross(side(0, y, w), side(0, Y, W), side(g, y, w), side(G, Y, W), thin, m);
    }
  }
  for (let f = 0; f < 4; f++) for (let i = 0; i < 10; i++) { const at = (k: number, up: number): V3 => { const a = k / 10 * Math.PI, y = 24 + Math.sin(a) * 19 + up, r = lerp(wide, y) - 0.4, u = -Math.cos(a) * (lerp(wide, 24) - lerp(leg, 24) + 0.4); return f === 0 ? P(u, y, r) : f === 1 ? P(r, y, -u) : f === 2 ? P(-u, y, -r) : P(-r, y, u); }; s.bar(at(i, 0), at(i + 1, 0), 0.7, ORANGE); s.bar(at(i, 3), at(i + 1, 3), 0.5, ORANGE); s.bar(at(i, 0), at(i, 3), 0.3, ORANGE); }
  // Lifts in the middle, the two decks, the one near the top, and the mast.
  s.lathe(8, turn, [[3.2, 0, DARK], [3.2, 143, DARK]]); s.lathe(4, turn + Math.PI / 4, [[30, 0, WHITE], [30, 13, PANE], [30, 15, WHITE], [30, 18, WHITE], [0.1, 18.4, WHITE]]);
  s.lathe(8, turn + Math.PI / 8, [[8.6, 142.4, WHITE], [14.2, 146.6, WHITE], [14.6, 147.6, PANE], [14.6, 150.6, WHITE], [14.9, 150.9, WHITE], [14.9, 152, PANE], [14.9, 155.2, WHITE], [14.6, 157.4, WHITE], [10, 158.4, WHITE], [6.4, 158.6, WHITE], [6.4, 162, WHITE], [0.1, 162.2, WHITE]]);
  s.lathe(12, turn, [[3, 246.6, WHITE], [6.6, 248.6, PANE], [6.8, 251.4, WHITE], [5.8, 253.2, WHITE], [2, 253.8, WHITE]]);
  for (let y = 252; y < 333;) { const Y = Math.min(333, y + 6), r = (h: number) => h < 288 ? 1.9 - (h - 252) * 0.018 : h < 312 ? 0.85 : 0.42; s.bar([0, y, 0], [0, Y, 0], r(y) * 2, paint((y + Y) / 2), coarse ? 5 : 8, r(Y - 0.01) * 2); y = Y; }
}

function skytree(s: Struts, _: City, coarse: boolean) {
  const wide = [[0, 34], [60, 28.5], [140, 23.5], [220, 19.5], [300, 16.4], [345, 15]] as const, N = coarse ? 12 : 24, step = coarse ? 15 : 7.5;
  // A triangle at the foot, a circle from 300 m on.
  const at = (i: number, y: number): V3 => { const a = i / N * 6.283185, k = Math.max(0, 1 - y / 300), r = lerp(wide, y) * (1 + k * 0.24 * Math.cos(3 * a)); return [Math.cos(a) * r, y, Math.sin(a) * r]; };
  for (let y = 0; y < 345; y += step) for (let i = 0; i < N; i++) { const Y = Math.min(345, y + step); s.bar(at(i, y), at(i, Y), 1.5 - y / 500, STEEL); s.bar(at(i, Y), at(i + 1, Y), 0.8, STEEL); s.cross(at(i, y), at(i, Y), at(i + 1, y), at(i + 1, Y), 0.7, STEEL); }
  s.lathe(12, 0, [[5.2, 0, SKY], [5.2, 340, SKY]]);
  s.lathe(20, 0, [[13, 336, PALE], [16, 343, PALE], [22.5, 350, PALE], [23.4, 351, PANE], [24.6, 356, PALE], [24.8, 357, PANE], [25.4, 361, PALE], [25.6, 363, SKY], [25, 368, PALE], [18, 371, PALE], [9.5, 372, PALE]]);
  for (let y = 372; y < 440; y += 11) for (let i = 0; i < 10; i++) { const p = (k: number, h: number): V3 => { const a = k / 10 * 6.283185; return [Math.cos(a) * 9.5, h, Math.sin(a) * 9.5]; }; s.bar(p(i, y), p(i, y + 11), 0.9, STEEL); s.cross(p(i, y), p(i, y + 11), p(i + 1, y), p(i + 1, y + 11), 0.6, STEEL); s.bar(p(i, y + 11), p(i + 1, y + 11), 0.6, STEEL); }
  s.lathe(20, 0, [[9.5, 436, PALE], [14.5, 443, PALE], [15.6, 445, PANE], [16.2, 451, PALE], [15.8, 455, SKY], [11, 458, PALE], [7.2, 459, PALE], [6.8, 480, PALE], [6.4, 497, PALE], [3.6, 498, PALE], [3.4, 560, PALE], [2.6, 562, PALE], [2.3, 612, PALE], [1.4, 613, PALE], [1.2, 634, PALE], [0.1, 634.2, PALE]]);
}

function rainbowBridge(s: Struts, city: City, coarse: boolean) {
  const d = unit([0.84, 0, 0.543]), P = (u: number, y: number, v: number): V3 => [d[0] * u - d[2] * v, y, d[2] * u + d[0] * v], SPAN = 285, SIDE = 400, DECK = 50, HALF = 15.5, step = coarse ? 24 : 12, top = 124, rope = (u: number) => { const a = Math.abs(u); return a <= SPAN ? 60 + (top - 60) * (a / SPAN) ** 2 : top + (DECK + 8 - top) * ((a - SPAN) / (SIDE - SPAN)); }; void city;
  for (const e of [1, -1]) {
    for (const u of [SPAN, -SPAN]) { s.bar(P(u, -4, e * 17.4), P(u, 30, e * 17), 7, PALE, 4, 6); s.bar(P(u, 30, e * 17), P(u, 92, e * 16), 6, PALE, 4, 5); s.bar(P(u, 92, e * 16), P(u, top + 2, e * 15.5), 5, PALE, 4, 4.4); }
    for (let u = -SIDE; u < SIDE; u += step) { const U = u + step; s.bar(P(u, rope(u), e * 15.5), P(U, rope(U), e * 15.5), 1, PALE, 5); if (Math.abs(U) < SPAN - 4) s.bar(P(U, rope(U), e * 15.5), P(U, DECK + 7, e * 15.5), 0.3, PALE); }
  }
  for (const u of [SPAN, -SPAN]) for (const y of [38, 64, 88, 112, top]) s.bar(P(u, y, -17), P(u, y, 17), 4.4, PALE);
  // Two decks with a truss between them.
  for (let u = -SIDE; u < SIDE; u += step) { const U = u + step; for (const y of [DECK, DECK + 7.5]) for (const v of [-HALF * 0.66, 0, HALF * 0.66]) s.bar(P(u, y, v), P(U, y, v), 0.9, PALE); for (const e of [1, -1]) { s.bar(P(u, DECK, e * HALF), P(U, DECK, e * HALF), 1.2, PALE); s.bar(P(u, DECK + 7.5, e * HALF), P(U, DECK + 7.5, e * HALF), 1.6, PALE); s.bar(P(u, DECK, e * HALF), P(u + step / 2, DECK + 7.5, e * HALF), 0.7, PALE); s.bar(P(u + step / 2, DECK + 7.5, e * HALF), P(U, DECK, e * HALF), 0.7, PALE); } }
  for (let u = -SIDE; u < SIDE; u += step) for (const y of [DECK + 0.4, DECK + 7.9]) s.bar(P(u, y, 0), P(u + step, y, 0), 0.2, PALE);
}

const MARKS: Mark[] = [
  { name: "Tokyo Tower", x: 4067.5, z: 3440.5, clear: 60, low: 24, reach: 62, build: tokyoTower },
  { name: "Skytree", x: 9962, z: -2274, clear: 60, low: 60, reach: 50, build: skytree },
  { name: "Rainbow Bridge", x: 5727, z: 5880, clear: 0, low: 0, reach: 420, build: rainbowBridge },
];
/** One of them stands where the survey has this building. */
export const replaced = (q: Building) => MARKS.some(m => m.clear && Math.hypot(q.x - m.x, q.z - m.z) < m.clear && q.height > m.low);
/** Those that reach into a square of the city. `fat`: bars thinner than this are drawn as wide as it. */
export function landmarks(b: Builder, city: City, x0: number, z0: number, size: number, coarse: boolean, fat = 0) {
  for (const m of MARKS) { if (m.x < x0 - m.reach || m.x > x0 + size + m.reach || m.z < z0 - m.reach || m.z > z0 + size + m.reach) continue; m.build(new Struts(b, (x, z) => x >= x0 && x < x0 + size && z >= z0 && z < z0 + size, [m.x, m.name === "Rainbow Bridge" ? 0 : city.ground(m.x, m.z), m.z], fat), city, coarse); }
}
