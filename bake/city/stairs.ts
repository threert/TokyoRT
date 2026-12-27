// Paths that go up too steeply to be walked as slopes are stairs. A tread lies level between two lines of equal height of the ground, a
// riser stands on each line; where the path gets flat the steps get lower until there are none. Along both sides a string wall that goes
// up with them, and a handrail on it.
import { layer } from "../layers.ts";
import { fraction, look, type Builder, type Look, type V3 } from "./build.ts";
import { coated, uneven } from "./craft.ts";
import { cut, turns, type Grid, type Multi, type Pt } from "./cut.ts";
import { ROAD, WALK, type City } from "./data.ts";

/** Steeper than this not even stairs go up. */
export const CLIFF = 1.3;
const RISE = 0.155, NOSE = 0.055, FROM = 0.17, FULL = 0.25;
const KINDS: { share: number; tread: Look; nose: Look; side: Look }[] = [
  // Cast on the spot, with a strip let into the edge or without; and slabs of granite.
  { share: 0.4, tread: look(0x9d9990, layer.concreteWorn, 0.93), nose: look(0xb4b0a6, layer.concreteWorn, 0.9), side: look(0x99958b, layer.concreteWorn, 0.93) },
  { share: 0.35, tread: look(0x96928a, layer.concreteWorn, 0.93), nose: look(0xa58a45, layer.paint, 0.75), side: look(0x948f86, layer.concreteWorn, 0.93) },
  { share: 0.25, tread: look(0x9a978f, layer.granite, 0.9), nose: look(0xaca99f, layer.granite, 0.86), side: look(0x8d8a82, layer.granite, 0.92) },
];
const RAIL = look(0x9a9f9f, layer.metal, 0.38, 0.7), DUST: [number, number, number] = [92, 86, 70];
const ease = (a: number, c: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (c - a))); return t * t * (3 - 2 * t); };

/** How much of a step there is at a place: none where one walks up without. */
const stepsAt = (city: City) => {
  const rise = (x: number, z: number, e: number) => Math.hypot(city.ground(x + e, z) - city.ground(x - e, z), city.ground(x, z + e) - city.ground(x, z - e)) / e / 2;
  return (x: number, z: number) => { const s = rise(x, z, 0.6); return s <= FROM ? 0 : ease(FROM, FULL, s) * (1 - ease(CLIFF, CLIFF + 0.25, s)) * ease(0.12, 0.19, rise(x, z, 2.5)); };
};
/** The squares, a metre wide, in which a path goes up in steps. */
export function climbs(city: City, x0: number, z0: number, x1: number, z1: number): Multi {
  const by = stepsAt(city), out: Multi = [], W = Math.round(x1 - x0) + 1, H = Math.round(z1 - z0) + 1, at = new Float32Array(W * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const x = x0 + i, z = z0 + j; at[j * W + i] = [[0, 0], [1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].some(([u, v]) => city.kindAt(x + u, z + v) === WALK) ? by(x, z) : 0; }
  // In rows, which are fewer to unite.
  for (let j = 0; j + 1 < H; j++) for (let i = 0; i + 1 < W;) { const on = (k: number) => Math.max(at[j * W + k], at[j * W + k + 1], at[(j + 1) * W + k], at[(j + 1) * W + k + 1]) > 0.02; if (!on(i)) { i++; continue; } let e = i + 1; while (e + 1 < W && on(e)) e++; out.push([[[x0 + i, z0 + j], [x0 + e, z0 + j], [x0 + e, z0 + j + 1], [x0 + i, z0 + j + 1]]]); i = e; }
  return out;
}

type Corner = { x: number; z: number; /** The path as a slope. */ s: number; w: number };
const mix = (a: Corner, c: Corner, t: number): Corner => ({ x: a.x + (c.x - a.x) * t, z: a.z + (c.z - a.z) * t, s: a.s + (c.s - a.s) * t, w: a.w + (c.w - a.w) * t });
/** What of a convex piece lies above (1) or below (-1) a height. */
const beyond = (p: Corner[], y: number, side: 1 | -1) => { const out: Corner[] = []; for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length], da = (a.s - y) * side, dc = (c.s - y) * side; if (da >= 0) out.push(a); if ((da > 0 && dc < 0) || (da < 0 && dc > 0)) { const q = mix(a, c, da / (da - dc)); q.s = y; out.push(q); } } return out; };

/** The part `area` of a cell's paths as stairs; `lift`: how high paths lie over the survey's ground. */
export function stairs(b: Builder, city: City, area: Multi, lift: number, grid: Grid) {
  if (!area.length) return;
  const by = stepsAt(city), top = (x: number, z: number) => city.ground(x, z) + lift, corner = (x: number, z: number): Corner => ({ x, z, s: top(x, z), w: by(x, z) }), known = new Map<string, Corner>(), get = (x: number, z: number) => { const k = `${x},${z}`; let c = known.get(k); if (!c) known.set(k, c = corner(x, z)); return c; };
  let r = fraction(Math.sin(Math.floor((b.ox + 32) / 128) * 3.7 + Math.floor((b.oz + 32) / 128) * 9.1) * 519.7); const kind = KINDS.find(k => (r -= k.share) < 0) ?? KINDS[0];
  const y = (c: Corner, step: number) => c.s + c.w * ((step + 1) * RISE - c.s);
  const uphill = (x: number, z: number): [number, number, number] => { const e = 0.3, u = (top(x + e, z) - top(x - e, z)) / e / 2, v = (top(x, z + e) - top(x, z - e)) / e / 2, l = Math.hypot(u, v); return [u / (l || 1), v / (l || 1), l]; };
  // Trodden in the middle of a flight and dirty where nobody treads: along the foot of each riser.
  const worn = (m: Look, x: number, z: number, step: number, dirt: number) => { const n = uneven(x * 0.5, 7, z * 0.5, 0.16), one = fraction(Math.sin(step * 12.9 + Math.floor(x / 1.8) * 3.1 + Math.floor(z / 1.8) * 7.7) * 437.5); return coated(m, n * (0.95 + 0.1 * one), dirt + 0.3 * Math.max(0, 1.02 - n), DUST, dirt * 0.5); };
  cut(area, grid, piece => {
    if (turns(piece) < 0) piece = piece.toReversed(); const all = piece.map(([x, z]) => get(x, z)), cx = all.reduce((s, c) => s + c.x, 0) / all.length, cz = all.reduce((s, c) => s + c.z, 0) / all.length, [ux, uz, steep] = uphill(cx, cz);
    // As triangles, on each of which the lines of equal height are straight.
    for (let k = 1; k + 1 < all.length; k++) {
      const tri = [all[0], all[k], all[k + 1]], lo = Math.min(...tri.map(c => c.s)), hi = Math.max(...tri.map(c => c.s));
      if (Math.max(...tri.map(c => c.w)) < 0.01) { const m = worn(kind.tread, cx, cz, 0, 0), l = Math.hypot(ux * steep, 1, uz * steep), i = tri.map(c => b.vertex(c.x, c.s, c.z, -ux * steep / l, 1 / l, -uz * steep / l, m)); b.tri(i[0], i[1], i[2]); continue; }
      for (let step = Math.floor(lo / RISE + 1e-6); step * RISE < hi - 1e-6; step++) {
        const band = beyond(beyond(tri, step * RISE, 1), (step + 1) * RISE, -1); if (band.length < 3) continue;
        const nose = step * RISE + Math.min(RISE * 0.45, NOSE * Math.max(0.1, steep)), dirt = step * RISE + RISE * 0.72;
        for (const [part, m] of [[beyond(band, nose, -1), worn(kind.nose, cx, cz, step, 0)], [beyond(beyond(band, nose, 1), dirt, -1), worn(kind.tread, cx, cz, step, 0.02)], [beyond(band, dirt, 1), worn(kind.tread, cx, cz, step, 0.22)]] as const) {
          if (part.length < 3) continue; const lean = steep * (1 - part[0].w), l = Math.hypot(lean, 1), i = part.map(c => b.vertex(c.x, y(c, step), c.z, -ux * lean / l, 1 / l, -uz * lean / l, m)); for (let q = 1; q + 1 < i.length; q++) b.tri(i[0], i[q], i[q + 1]);
        }
        for (let q = 0; q < band.length; q++) {
          const a = band[q], c = band[(q + 1) % band.length]; if (Math.abs(a.s - step * RISE) > 1e-7 || Math.abs(c.s - step * RISE) > 1e-7 || Math.max(a.w, c.w) < 0.02) continue;
          const m = worn(kind.side, cx, cz, step, 0.12), v = (c: Corner, up: number): V3 => [c.x, c.s + up, c.z], low = (c: Corner) => b.vertex(...v(c, -0.01), -ux, 0, -uz, { ...m, cavity: 150 }), high = (c: Corner) => b.vertex(...v(c, c.w * RISE), -ux, 0, -uz, m), i = [low(a), low(c), high(c), high(a)];
          // Its front is towards the foot: the band is on the left of a line that goes round it.
          const n = (c.z - a.z) * ux - (c.x - a.x) * uz; if (n < 0) { b.tri(i[0], i[2], i[1]); b.tri(i[0], i[3], i[2]); } else { b.tri(i[0], i[1], i[2]); b.tri(i[0], i[2], i[3]); }
        }
      }
    }
  });
  for (const poly of area) for (const ring of poly) sides(b, city, ring, poly, { x0: b.ox, z0: b.oz, get: corner, kind, uphill, y });
}

type Side = { x0: number; z0: number; get: (x: number, z: number) => Corner; kind: (typeof KINDS)[number]; uphill: (x: number, z: number) => [number, number, number]; y: (c: Corner, step: number) => number };
const inside = (x: number, z: number, poly: Pt[][]) => { let c = false; for (const r of poly) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
/** The edge of a flight: a string wall where it goes up along it, or else the ends of the steps. */
function sides(b: Builder, city: City, ring: Pt[], poly: Pt[][], { x0, z0, get, kind, uphill, y }: Side) {
  const size = 64, n = ring.length - (ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? 1 : 0), WIDE = 0.15, OVER = 0.09;
  type P = { c: Corner; /** Out of the flight. */ n: Pt }; let run: P[] = [];
  const wall = () => {
    const p = run; run = []; if (p.length < 2) return; let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i].c.x - p[i - 1].c.x, p[i].c.z - p[i - 1].c.z); if (l < 0.9) return;
    const at = (i: number, w: number, up: number): V3 => { const { c, n } = p[i]; return [c.x - n[0] * w, c.s + up, c.z - n[1] * w]; }, H = RISE + OVER, front = (p[1].c.x - p[0].c.x) * p[0].n[1] - (p[1].c.z - p[0].c.z) * p[0].n[0] < 0, q = (a: V3, c: V3, d: V3, e: V3, m: Look) => front ? b.quad(a, c, d, e, m) : b.quad(c, a, e, d, m);
    for (let i = 0; i + 1 < p.length; i++) {
      const { x, z } = p[i].c, t = uneven(x * 0.4, 11, z * 0.4, 0.14), m = coated(kind.side, t, 0.06 + 0.4 * Math.max(0, 1 - t)), cap = { ...coated(m, 1.06), edge: 120 }, C = 0.012;
      q(at(i + 1, 0, -0.5), at(i, 0, -0.5), at(i, 0, H - C), at(i + 1, 0, H - C), m); q(at(i + 1, 0, H - C), at(i, 0, H - C), at(i, C, H), at(i + 1, C, H), cap); q(at(i + 1, C, H), at(i, C, H), at(i, WIDE - C, H), at(i + 1, WIDE - C, H), cap); q(at(i + 1, WIDE - C, H), at(i, WIDE - C, H), at(i, WIDE, H - C), at(i + 1, WIDE, H - C), cap); q(at(i + 1, WIDE, H - C), at(i, WIDE, H - C), at(i, WIDE, -0.05), at(i + 1, WIDE, -0.05), m);
    }
    for (const [i, s] of [[0, 1], [p.length - 1, -1]] as const) { const f = [at(i, WIDE, -0.05), at(i, 0, -0.5), at(i, 0, H), at(i, WIDE, H)]; if (s > 0 === front) b.quad(f[1], f[0], f[3], f[2], kind.side); else b.quad(f[0], f[1], f[2], f[3], kind.side); }
    if (Math.abs(p[0].c.s - p[p.length - 1].c.s) < 0.7) return;
    // A handrail, on posts let into the wall, bent down at both ends.
    const G = 0.86, mid = WIDE / 2, rail = p.map((_, i) => at(i, mid, G)).filter((_, i) => i % 2 === 0 || i === p.length - 1), dx = (i: number, k: number) => { const l = Math.hypot(p[k].c.x - p[i].c.x, p[k].c.z - p[i].c.z) || 1; return [(p[i].c.x - p[k].c.x) / l * 0.12, (p[i].c.z - p[k].c.z) / l * 0.12]; }, [ax, az] = dx(0, 1), [ex, ez] = dx(p.length - 1, p.length - 2), A = rail[0], E = rail[rail.length - 1];
    b.bar([[A[0] + ax, A[1] - 0.14, A[2] + az], [A[0] + ax, A[1], A[2] + az], ...rail, [E[0] + ex, E[1], E[2] + ez], [E[0] + ex, E[1] - 0.14, E[2] + ez]], 0.019, RAIL, 8);
    let since = 9; for (let i = 0; i < p.length; i++) { if (i) since += Math.hypot(p[i].c.x - p[i - 1].c.x, p[i].c.z - p[i - 1].c.z); if (since < 1.35 && i < p.length - 1) continue; since = 0; b.bar([at(i, mid, H - 0.02), at(i, mid, G)], 0.017, RAIL, 7); }
  };
  for (let i = 0; i < n; i++) {
    const p = ring[i], q = ring[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.004) continue; const tx = (q[0] - p[0]) / l, tz = (q[1] - p[1]) / l, mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, s = inside(mx + tz * 0.01, mz - tx * 0.01, poly) ? -1 : 1, out: Pt = [tz * s, -tx * s];
    // The border of the cell is no edge: the next one goes on.
    const border = (v: number, a: number, c: number, o: number) => Math.abs(a - c) < 0.004 && (Math.abs(a - o) < 0.004 || Math.abs(a - o - size) < 0.004) && v > -1; if (border(0, p[0], q[0], x0) || border(0, p[1], q[1], z0)) { wall(); continue; }
    const k = Math.max(1, Math.round(l / 0.3));
    for (let j = 0; j < k; j++) {
      const a = get(p[0] + (q[0] - p[0]) * j / k, p[1] + (q[1] - p[1]) * j / k), c = get(p[0] + (q[0] - p[0]) * (j + 1) / k, p[1] + (q[1] - p[1]) * (j + 1) / k), x = (a.x + c.x) / 2, z = (a.z + c.z) / 2, [ux, uz] = uphill(x, z), beyond = city.kindAt(x + out[0] * 0.35, z + out[1] * 0.35);
      if (Math.min(a.w, c.w) > 0.45 && Math.abs(tx * ux + tz * uz) > 0.6 && beyond !== WALK && beyond !== ROAD) { const last = run[run.length - 1]; if (last && last.n[0] * out[0] + last.n[1] * out[1] < 0.7) wall(); if (!run.length) run.push({ c: a, n: out }); else { const o = run[run.length - 1].n, m = Math.hypot(o[0] + out[0], o[1] + out[1]) || 1; run[run.length - 1].n = [(o[0] + out[0]) / m, (o[1] + out[1]) / m]; } run.push({ c, n: out }); continue; }
      wall(); if (Math.max(a.w, c.w) < 0.02) continue;
      const lo = Math.min(a.s, c.s), hi = Math.max(a.s, c.s); for (let step = Math.floor(lo / RISE + 1e-6); step * RISE < hi - 1e-6 || step * RISE <= lo; step++) {
        const cutAt = (v: number) => Math.min(1, Math.max(0, (v - a.s) / (c.s - a.s || 1))), f = [cutAt(step * RISE), cutAt((step + 1) * RISE)].sort((u, v) => u - v); if (hi - lo < 1e-6) { f[0] = 0; f[1] = 1; } if (f[1] - f[0] < 1e-4) continue;
        const A = mix(a, c, f[0]), C = mix(a, c, f[1]), v = (c: Corner, h: number): V3 => [c.x, h, c.z], m = kind.side; if (s > 0) b.quad(v(C, C.s - 0.12), v(A, A.s - 0.12), v(A, y(A, step)), v(C, y(C, step)), m); else b.quad(v(A, A.s - 0.12), v(C, C.s - 0.12), v(C, y(C, step)), v(A, y(A, step)), m);
      }
    }
  }
  wall();
}
