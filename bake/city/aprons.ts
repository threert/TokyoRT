// Forecourts, loops for buses, wide mouths of streets: carriageway on which the map has no paint. Nobody leaves such ground bare. Along its
// kerbs stand ranks of bays, lanes run round it at a car's width from each other, and what is left in the middle is hatched, with soft posts
// round it. All of it follows from one thing, how far it is to the kerb: a lane is a line at the same distance from it.
import { CELL, Dice, ROAD, type City } from "./data.ts";
import { lines as painting, pieces } from "./lanes.ts";
import { painted } from "./street.ts";
import type { V3 } from "./build.ts";
import { look } from "./build.ts";
import { write } from "./text.ts";

type Pt = [number, number]; type Shape = Pt[][];
export type Stand = { x: number; z: number; /** The way it looks. */ fx: number; fz: number; kind: "cab" | "bus" | "car"; taken: boolean };
export type Apron = { white: Shape[]; yellow: Shape[]; stands: Stand[]; posts: Pt[] };
/** A line at one distance from the kerb, by the metre, with the kerb on its left: that is how one drives here. */
type Line = { p: Pt[]; round: boolean };
const C = 2, H = CELL / C, S = 0.5, WIDE = 5.6, NONE = look(0xffffff, 0), LANES = [6.4, 9.7, 13], MOST = 30000;
type Known = { paint: Map<string, Uint8Array>; deep: Map<string, Uint8Array>; bare: Map<string, Uint8Array>; of: Map<string, Apron | null>; cells: Map<string, Apron> }; const known = new WeakMap<City, Known>();

/** What is painted on a cell and stands there. The same whoever asks: a whole forecourt is worked out at once. */
export function aprons(city: City, x0: number, z0: number): Apron {
  let k = known.get(city); if (!k) known.set(city, k = { paint: new Map(), deep: new Map(), bare: new Map(), of: new Map(), cells: new Map() }); const id = `${x0},${z0}`, had = k.cells.get(id); if (had) return had;
  const all = new Set<Apron>(), out: Apron = { white: [], yellow: [], stands: [], posts: [] }, i0 = Math.round(x0 / C), j0 = Math.round(z0 / C);
  for (let j = -2; j < H + 2; j++) for (let i = -2; i < H + 2; i++) if (free(city, k, i0 + i, j0 + j)) { const a = whole(city, k, i0 + i, j0 + j); if (a) all.add(a); }
  const near = (s: Shape) => { let a = 1e9, b = -1e9, c = 1e9, d = -1e9; for (const [x, z] of s[0]) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, z); d = Math.max(d, z); } return b > x0 - 1 && a < x0 + CELL + 1 && d > z0 - 1 && c < z0 + CELL + 1; }, here = (x: number, z: number) => x >= x0 && x < x0 + CELL && z >= z0 && z < z0 + CELL;
  for (const a of all) { out.white.push(...a.white.filter(near)); out.yellow.push(...a.yellow.filter(near)); out.stands.push(...a.stands.filter(s => here(s.x, s.z))); out.posts.push(...a.posts.filter(p => here(...p))); }
  k.cells.set(id, out); return out;
}
/** By places two metres apart, 64 m at a time. */
function chunk(m: Map<string, Uint8Array>, i: number, j: number, at: (i: number, j: number) => boolean): boolean {
  const a = Math.floor(i / H), c = Math.floor(j / H), id = `${a},${c}`; let l = m.get(id); if (!l) { m.set(id, l = new Uint8Array(H * H)); for (let q = 0; q < H; q++) for (let p = 0; p < H; p++) if (at(a * H + p, c * H + q)) l[q * H + p] = 1; } return l[(j - c * H) * H + i - a * H] === 1;
}
const RING = Array.from({ length: 12 }, (_, i): Pt => [Math.cos(i * Math.PI / 6) * WIDE, Math.sin(i * Math.PI / 6) * WIDE]);
/** Whether there is paint near a place, or crossings on all sides of it: the middle of a junction is left bare. */
function painted0(city: City, k: Known, i: number, j: number): boolean {
  const a = Math.floor(i / H), c = Math.floor(j / H), id = `${a},${c}`; let l = k.paint.get(id);
  if (!l) {
    k.paint.set(id, l = new Uint8Array(H * H)); const X = a * CELL, Z = c * CELL, far = 26, stripes: Pt[] = [];
    for (const [p, q, r, t] of painting(city, X - far, Z - far, X + CELL + far, Z + CELL + far)) {
      const x0 = (p[0] + t[0]) / 2, z0 = (p[1] + t[1]) / 2, x1 = (q[0] + r[0]) / 2, z1 = (q[1] + r[1]) / 2, wide = Math.hypot(p[0] - t[0], p[1] - t[1]), long = Math.hypot(x1 - x0, z1 - z0), m = Math.max(1, Math.ceil(long / 1.5)); if (wide > 0.3 && long > 1.5) stripes.push([(x0 + x1) / 2, (z0 + z1) / 2]);
      for (let f = 0; f <= m; f++) { const u = (x0 + (x1 - x0) * f / m - X) / C, v = (z0 + (z1 - z0) * f / m - Z) / C; for (let q = Math.max(0, Math.floor(v - 3)); q <= Math.min(H - 1, v + 3); q++) for (let p = Math.max(0, Math.floor(u - 3)); p <= Math.min(H - 1, u + 3); p++) if ((p + 0.5 - u) ** 2 + (q + 0.5 - v) ** 2 < 6.8) l[q * H + p] = 1; }
    }
    if (stripes.length > 8) for (let q = 0; q < H; q++) for (let p = 0; p < H; p++) { if (l[q * H + p]) continue; let mask = 0; for (const [x, z] of stripes) { const dx = x - X - (p + 0.5) * C, dz = z - Z - (q + 0.5) * C; if (dx * dx + dz * dz < far * far) mask |= 1 << Math.floor((Math.atan2(dz, dx) / Math.PI + 1) * 8) % 16; } let gap = 0, run = 0; for (let n = 0; n < 32; n++) { if (mask >> n % 16 & 1) run = 0; else gap = Math.max(gap, ++run); } if (gap < 10) l[q * H + p] = 1; }
  }
  return l[(j - c * H) * H + i - a * H] === 1;
}
const lone = (city: City, k: Known, i: number, j: number) => city.kindAt((i + 0.5) * C, (j + 0.5) * C) === ROAD && !painted0(city, k, i, j);
/** Without paint, and where it is wide or near to that. */
function free(city: City, k: Known, i: number, j: number): boolean {
  return chunk(k.bare, i, j, (i, j) => { if (!lone(city, k, i, j)) return false; for (let q = -5; q <= 5; q++) for (let p = -5; p <= 5; p++) if (p * p + q * q <= 26 && chunk(k.deep, i + p, j + q, (i, j) => lone(city, k, i, j) && RING.every(([x, z]) => city.kindAt((i + 0.5) * C + x, (j + 0.5) * C + z) === ROAD))) return true; return false; });
}
/** The forecourt that a place belongs to. None if it is without end: a harbour, an airfield. */
function whole(city: City, k: Known, i: number, j: number): Apron | null {
  const had = k.of.get(`${i},${j}`); if (had !== undefined) return had; const list: Pt[] = [[i, j]], seen = new Set([`${i},${j}`]); let vast = false;
  for (let n = 0; n < list.length; n++) { const [a, c] = list[n]; for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const id = `${a + p},${c + q}`; if (seen.has(id) || !free(city, k, a + p, c + q)) continue; if (list.length > MOST || k.of.get(id) === null) { vast = true; break; } seen.add(id); list.push([a + p, c + q]); } if (vast) break; }
  const out = vast || list.length < 110 ? null : lay(city, list); for (const id of seen) k.of.set(id, out); return out;
}

/** To the nearest place that is not set, in metres. */
function reach(set: Uint8Array, w: number, h: number): Float32Array {
  const vx = new Float32Array(w * h).fill(999), vz = new Float32Array(w * h).fill(999); for (let k = 0; k < w * h; k++) if (!set[k]) vx[k] = vz[k] = 0;
  const pass = (dj: number, di: number, from: Pt[]) => { for (let j = dj > 0 ? 0 : h - 1; j >= 0 && j < h; j += dj) for (let i = di > 0 ? 0 : w - 1; i >= 0 && i < w; i += di) { const k = j * w + i; if (!set[k]) continue; for (const [a, c] of from) { const p = i + a, q = j + c; if (p < 0 || q < 0 || p >= w || q >= h) continue; const n = q * w + p; if (vx[n] > 900) continue; const X = vx[n] + a, Z = vz[n] + c; if (X * X + Z * Z < vx[k] ** 2 + vz[k] ** 2) { vx[k] = X; vz[k] = Z; } } } };
  for (let r = 0; r < 2; r++) { pass(1, 1, [[-1, 0], [0, -1], [-1, -1], [1, -1]]); pass(1, -1, [[1, 0], [1, -1]]); pass(-1, -1, [[1, 0], [0, 1], [1, 1], [-1, 1]]); pass(-1, 1, [[-1, 0], [-1, 1]]); }
  let d = new Float32Array(w * h); for (let k = 0; k < w * h; k++) d[k] = Math.min(60, Math.max(0, Math.hypot(vx[k], vz[k]) - 0.5) * S);
  // The kerb is known by the half metre: even it out, or every line would tremble.
  for (let r = 0; r < 2; r++) for (const step of [1, w]) { const o = new Float32Array(w * h); for (let k = 3 * step; k < w * h - 3 * step; k++) o[k] = (d[k] * 2 + (d[k - step] + d[k + step]) * 1.5 + d[k - 2 * step] + d[k + 2 * step]) / 7; d = o; }
  return d;
}

function lay(city: City, list: Pt[]): Apron {
  const out: Apron = { white: [], yellow: [], stands: [], posts: [] }, PAD = 18; let a = 1e9, b = -1e9, c = 1e9, e = -1e9; for (const [i, j] of list) { a = Math.min(a, i); b = Math.max(b, i); c = Math.min(c, j); e = Math.max(e, j); }
  const ox = a * C - PAD, oz = c * C - PAD, w = ((b - a + 1) * C + 2 * PAD) / S, h = ((e - c + 1) * C + 2 * PAD) / S, road = new Uint8Array(w * h), mine = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (city.kindAt(ox + (i + 0.5) * S, oz + (j + 0.5) * S) === ROAD) road[j * w + i] = 1;
  const n = C / S; for (const [i, j] of list) { const p = (i - a) * n + PAD / S, q = (j - c) * n + PAD / S; for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) mine[(q + v) * w + p + u] = 1; }
  // The kerb next to it is its own as well.
  const D = reach(road, w, h), off = reach(mine.map(m => m ? 0 : 1), w, h), E = reach(mine.map((m, k) => m || (!road[k] && off[k] < 5) ? 1 : 0), w, h);
  let deep = 0; for (let k = 0; k < w * h; k++) if (mine[k]) deep = Math.max(deep, D[k]); if (deep < 8) return out;
  // Where the map has a way, one drives: no island there.
  const way0 = new Uint8Array(w * h).fill(1); for (let z = oz; z < oz + h * S; z += 24) for (let x = ox; x < ox + w * S; x += 24) for (const { a, b } of pieces(city, x + 12, z + 12, 12)) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / S)); for (let f = 0; f <= n; f++) { const i = Math.floor((a[0] + (b[0] - a[0]) * f / n - ox) / S), j = Math.floor((a[1] + (b[1] - a[1]) * f / n - oz) / S); if (i >= 0 && j >= 0 && i < w && j < h) way0[j * w + i] = 0; } }
  const drive = reach(way0, w, h);
  const read = (F: Float32Array) => (x: number, z: number): number => { const u = Math.min(w - 2, Math.max(0, (x - ox) / S - 0.5)), v = Math.min(h - 2, Math.max(0, (z - oz) / S - 0.5)), i = Math.floor(u), j = Math.floor(v), p = u - i, q = v - j, k = j * w + i; return (F[k] * (1 - p) + F[k + 1] * p) * (1 - q) + (F[k + w] * (1 - p) + F[k + w + 1] * p) * q; }, kerb = read(D), rim = read(E);
  const lines = (F: Float32Array): Line[] => follow(F, w, h).map(l => { const p = even(l.map(([u, v]): Pt => [ox + (u + 0.5) * S, oz + (v + 0.5) * S])); return p; }).filter(l => l.p.length > 4).map(l => { const m = l.p.length >> 1, [x, z] = l.p[m], [f, g] = way(l, m); return kerb(x + g, z - f) > kerb(x - g, z + f) ? { ...l, p: l.p.reverse() } : l; });
  /** A strip along a line, `u` metres along and `v` to the right. */
  const strip = (l: Line, u0: number, u1: number, v0: number, v1: number): Shape => { const us = [u0]; for (let u = Math.floor(u0) + 1; u < u1 - 0.2; u++) if (u > u0 + 0.2) us.push(u); us.push(u1); const at = (u: number, v: number): Pt => { const [x, z] = place(l, u), [f, g] = way(l, u); return [x - g * v, z + f * v]; }; return [[...us.map(u => at(u, v0)), ...us.reverse().map(u => at(u, v1))]]; };
  const level = (at: number) => { const F = new Float32Array(w * h); for (let k = 0; k < w * h; k++) F[k] = D[k] - at; return lines(F); };
  const busy = (x: number, z: number) => rim(x, z) < 0.6;

  const firm = (x: number, z: number) => road[Math.min(h - 1, Math.max(0, Math.floor((z - oz) / S))) * w + Math.min(w - 1, Math.max(0, Math.floor((x - ox) / S)))] === 0;
  // Ranks along the kerb, though not at a strip between two roads: cabs, buses, or whoever stops to load.
  for (const l of level(1.7)) {
    const long = l.p.length - 1, turn = (u0: number, u1: number) => { const [f, g] = way(l, u0 + 0.5); for (let u = u0 + 1; u <= u1 - 0.4; u += 1) { const [p, q] = way(l, u); if (Math.abs(f * q - g * p) > 0.17 || f * p + g * q < 0) return true; } return false; };
    const good = (u0: number, u1: number) => { if (u1 > long) return false; for (let u = u0; u <= u1; u++) { const [x, z] = place(l, u), [f, g] = way(l, u); if (busy(x, z) || !firm(x + g * 2.6, z - f * 2.6) || !firm(x + g * 4.4, z - f * 4.4) || city.buildingAt(x, z) || Math.abs(kerb(x, z) - 1.7) > 0.4 || kerb(x - g * 3, z + f * 3) < 3.6) return false; } return !turn(u0, u1); };
    for (let u = 1; u < long - 8;) {
      const d = new Dice(...l.p[Math.floor(u)], 263), r = d.next(), kind = r < 0.26 ? "bus" : r < 0.68 ? "cab" : "car", L = kind === "bus" ? 13.6 : kind === "cab" ? 5.6 : 6, most = kind === "bus" ? 1 + d.int(4) : 3 + d.int(8); let n = 0; while (n < most && good(u + n * L, u + (n + 1) * L)) n++;
      if (n < (kind === "bus" ? 1 : 2)) { u += 1; continue; } const wait = Math.round(n * d.range(kind === "car" ? 0.2 : 0.4, 1.1)), wide = kind === "bus" ? 1.55 : 1.05, ink = kind === "bus" ? out.yellow : out.white;
      ink.push(strip(l, u, u + n * L, wide, wide + 0.12));
      for (let i = 0; i <= n; i++) ink.push(strip(l, Math.max(0, u + i * L - 0.06), u + i * L + 0.06, -1.25, wide));
      for (let i = 0; i < n; i++) {
        const at = u + (i + 0.5) * L, [x, z] = place(l, at), [fx, fz] = way(l, at);
        if (kind === "bus" || (kind === "cab" && (i === n - 1 || d.chance(0.25)))) { const into: Shape[] = [], s = kind === "bus" ? 2.6 : 0; write(undefined, { o: [x + fx * s, 0, z + fz * s] as V3, tx: -fz, tz: fx, nx: 0, nz: 0, up: [fx, fz] }, kind === "bus" ? "バス" : "TAXI", 0, 0, kind === "bus" ? 1.6 : 1.7, kind === "bus" ? 4.6 : 1.4, { font: 3, look: NONE, vertical: kind === "bus", fit: kind !== "bus", into: into as Pt[][][] }); ink.push(...into); }
        // Who comes first stands at the front.
        out.stands.push({ x, z, fx, fz, kind, taken: kind === "car" ? d.chance(0.5) : n - 1 - i < wait && d.chance(0.94) });
      }
      u += n * L + d.range(3, 12);
    }
  }
  // What is left in the middle: where another lane has no room.
  const F = new Float32Array(w * h), zones: { ring: Line; at: number }[] = [], inner = read(F), over = (x: number, z: number) => zones.some(q => inside(q.ring.p, x, z));
  for (const at of [...LANES].reverse()) {
    const G = new Float32Array(w * h); for (let k = 0; k < w * h; k++) G[k] = Math.min(D[k] - at, E[k] - 2.5, drive[k] - 2.6);
    for (const ring of lines(G)) { if (!ring.round) continue; const area = Math.abs(size(ring.p)); if (area < 14 || zones.some(q => inside(ring.p, ...q.ring.p[0]) || inside(q.ring.p, ...ring.p[0]))) continue; zones.push({ ring, at });
      let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const [x, z] of ring.p) { u0 = Math.min(u0, x); u1 = Math.max(u1, x); v0 = Math.min(v0, z); v1 = Math.max(v1, z); }
      for (let j = Math.max(0, Math.floor((v0 - oz) / S) - 2); j < Math.min(h, (v1 - oz) / S + 2); j++) for (let i = Math.max(0, Math.floor((u0 - ox) / S) - 2); i < Math.min(w, (u1 - ox) / S + 2); i++) { const k = j * w + i; if (G[k] > -0.6 && F[k] === 0) F[k] = G[k]; }
      const long = ring.p.length - 1, d = new Dice(...ring.p[0], 265); out.white.push(...Array.from({ length: Math.ceil(long / 8) }, (_, i) => strip(ring, i * 8, Math.min(long, i * 8 + 8), 0, 0.15)));
      // Stripes across it at a slant, a band of them if it is large.
      let sx = 0, sz = 0; for (let i = 0; i < long; i++) { const [f, g] = way(ring, i), c2 = f * f - g * g, s2 = 2 * f * g; sx += c2; sz += s2; } const turn = Math.atan2(sz, sx) / 2 + Math.PI / 4, f = Math.cos(turn), g = Math.sin(turn), mx = (u0 + u1) / 2, mz = (v0 + v1) / 2, R = Math.hypot(u1 - u0, v1 - v0) / 2;
      const runs = (c: number): Pt[] => { const o: Pt[] = []; let from: number | undefined; for (let s = -R; s <= R + 0.2; s += 0.2) { const x = mx - g * c + f * s, z = mz + f * c + g * s, on = inside(ring.p, x, z) && inner(x, z) > 0.12 && inner(x, z) < 3; if (on) from ??= s; else if (from !== undefined) { if (s - from > 0.5) o.push([from, s - 0.2]); from = undefined; } } return o; };
      for (let c = -R; c < R; c += 1.45) { const l = runs(c), m = runs(c + 0.45); for (const [s0, s1] of l) { const o = m.find(([p, q]) => p < s1 && q > s0); if (!o) continue; const at = (c: number, s: number): Pt => [mx - g * c + f * s, mz + f * c + g * s]; out.white.push([[at(c, s0), at(c, s1), at(c + 0.45, o[1]), at(c + 0.45, o[0])]]); } }
      // Wide enough inside: cabs wait there in rows for their turn, or buses for theirs.
      let room = 0; for (let j = 0; j < 40; j++) for (let i = 0; i < 40; i++) { const x = u0 + (u1 - u0) * i / 40, z = v0 + (v1 - v0) * j / 40; if (inside(ring.p, x, z)) room = Math.max(room, inner(x, z)); }
      if (room > 6) {
        const a = turn - Math.PI / 4, p = Math.cos(a), q = Math.sin(a), bus = room > 8 && d.chance(0.4), L = bus ? 13 : 5.4, B = bus ? 3.5 : 2.7, at = (u: number, v: number): Pt => [mx + p * u - q * v, mz + q * u + p * v], fits = (u: number, v: number) => { for (const e of [-1, 0, 1]) for (const g of [-1, 1]) { const [x, z] = at(u + e * L / 2, v + g * B / 2); if (!inside(ring.p, x, z) || inner(x, z) < 3.3) return false; } return true; }, full = d.range(0.45, 0.95), ink = bus ? out.yellow : out.white, bar = (u0: number, u1: number, v0: number, v1: number): Shape => [[at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]];
        for (let v = -R; v < R; v += B) { const row: number[] = []; for (let u = R; u > -R; u -= L) if (fits(u, v)) row.push(u); for (const [n, u] of row.entries()) { for (const e of [-1, 1]) ink.push(bar(u - L / 2, u + L / 2, v + e * B / 2 - 0.05, v + e * B / 2 + 0.05)); if (n === 0 || bus) ink.push(bar(u + L / 2 - 0.1, u + L / 2, v - B / 2, v + B / 2)); const [x, z] = at(u + (bus ? 0 : d.range(-0.25, 0.25)), v + d.range(-0.12, 0.12)); if (!city.buildingAt(x, z)) out.stands.push({ x, z, fx: p, fz: q, kind: bus ? "bus" : "cab", taken: bus ? d.chance(0.5) : n < row.length * full && d.chance(0.94) }); } }
      }
      if (d.chance(0.75)) { const step = d.range(1.8, 2.6); for (let u = 0.5; u < long - 0.6; u += step) if (d.chance(0.92)) { const [x, z] = place(ring, u), [f, g] = way(ring, u); out.posts.push([x - g * 0.45, z + f * 0.45]); } }
    }
  }
  // Lanes round it: broken lines, and now and then an arrow between them.
  for (const [i, at] of [3.2, ...LANES].entries()) for (const l of level(at)) {
    const long = l.p.length - 1, d = new Dice(...l.p[0], 269 + i), fits = (u: number) => { const [x, z] = place(l, u), [f, g] = way(l, u); return !busy(x, z) && !over(x, z) && kerb(x - g * 2.4, z + f * 2.4) > at + 1.6 && zones.every(q => l.p.length < 4 || !inside(q.ring.p, x - g * 0.6, z + f * 0.6)); };
    if (i === 0) { for (let u = 9; u < long - 6; u += d.range(24, 40)) { const [x, z] = place(l, u), [f, g] = way(l, u); if (fits(u - 2) && fits(u + 2) && Math.abs(kerb(x, z) - at) < 0.4) out.white.push(...painted({ kind: 5, variant: 0, x: x - g * 1.5, z: z + f * 1.5, rot: Math.atan2(f, g), scale: 1 } as Parameters<typeof painted>[0]).white as Shape[]); } continue; }
    for (let u = 0.5; u + 4 < long; u += 8) if (fits(u) && fits(u + 2) && fits(u + 4)) out.white.push(strip(l, u, u + 4, -0.075, 0.075));
  }
  return out;
}

/** Where a field is nought: lines from one side of a square to another, put together. Higher on one side of them all along. */
function follow(F: Float32Array, w: number, h: number): Pt[][] {
  const next = new Map<number, number>(), at = new Map<number, Pt>(), edge = (i: number, j: number, down: boolean) => { const k = (j * w + i) * 2 + (down ? 1 : 0); if (!at.has(k)) { const p = F[j * w + i], q = F[down ? (j + 1) * w + i : j * w + i + 1], t = p / (p - q); at.set(k, down ? [i, j + t] : [i + t, j]); } return k; };
  for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
    const a = F[j * w + i] > 0, b = F[j * w + i + 1] > 0, c = F[(j + 1) * w + i + 1] > 0, d = F[(j + 1) * w + i] > 0, m = (a ? 1 : 0) | (b ? 2 : 0) | (c ? 4 : 0) | (d ? 8 : 0); if (m === 0 || m === 15) continue;
    const T = () => edge(i, j, false), R = () => edge(i + 1, j, true), B = () => edge(i, j + 1, false), L = () => edge(i, j, true), go = (p: number, q: number) => next.set(p, q);
    // Higher on the right.
    if (m === 1) go(T(), L()); else if (m === 2) go(R(), T()); else if (m === 3) go(R(), L()); else if (m === 4) go(B(), R()); else if (m === 6) go(B(), T()); else if (m === 7) go(B(), L()); else if (m === 8) go(L(), B()); else if (m === 9) go(T(), B()); else if (m === 11) go(R(), B()); else if (m === 12) go(L(), R()); else if (m === 13) go(T(), R()); else if (m === 14) go(L(), T()); else if (m === 5) { go(T(), L()); go(B(), R()); } else { go(R(), T()); go(L(), B()); }
  }
  const out: Pt[][] = [], into = new Set(next.values()), take = (k: number) => { const l: Pt[] = []; for (let q: number | undefined = k; q !== undefined;) { l.push(at.get(q)!); const n = next.get(q); next.delete(q); q = n; } return l; };
  for (const k of [...next.keys()]) if (!into.has(k) && next.has(k)) out.push(take(k)); for (const k of [...next.keys()]) if (next.has(k)) out.push(take(k)); return out;
}
/** A line with a point to every metre, evened out. */
function even(l: Pt[]): Line {
  const round = l.length > 3 && Math.hypot(l[0][0] - l[l.length - 1][0], l[0][1] - l[l.length - 1][1]) < 0.01; let long = 0; for (let i = 1; i < l.length; i++) long += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]);
  const n = Math.max(1, Math.round(long)); let p: Pt[] = [], s = 0, k = 0; for (let i = 1; i < l.length && k <= n; i++) { const L = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); while (k <= n && k * long / n <= s + L + 1e-6) { const t = L ? (k * long / n - s) / L : 0; p.push([l[i - 1][0] + (l[i][0] - l[i - 1][0]) * t, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * t]); k++; } s += L; }
  const m = p.length; for (let r = 0; r < 6; r++) { p = p.map((q, i): Pt => { if (!round && (i === 0 || i === m - 1)) return q; const a = p[i === 0 ? m - 2 : i - 1], b = p[i === m - 1 ? 1 : i + 1]; return [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4]; }); }
  return { p, round };
}
const place = (l: Line, u: number): Pt => { const i = Math.min(l.p.length - 2, Math.max(0, Math.floor(u))), t = u - i, a = l.p[i], b = l.p[i + 1]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
const way = (l: Line, u: number): Pt => { const n = l.p.length - 1, at = (v: number) => l.round ? l.p[((Math.round(v) % n) + n) % n] : l.p[Math.min(n, Math.max(0, Math.round(v)))], t = u - Math.floor(u), i = Math.floor(u), d = (k: number): Pt => { const a = at(k - 1), b = at(k + 1), x = b[0] - a[0], z = b[1] - a[1], L = Math.hypot(x, z) || 1; return [x / L, z / L]; }, p = d(i), q = d(i + 1), x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t, L = Math.hypot(x, z) || 1; return [x / L, z / L]; };
const size = (p: Pt[]) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
const inside = (p: Pt[], x: number, z: number) => { let o = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > z !== p[j][1] > z && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) o = !o; return o; };
