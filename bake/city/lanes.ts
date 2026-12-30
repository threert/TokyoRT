// What traffic does to a road, for any street that the map knows: lines that run on in one curve, tracks where the wheels go and oil
// between them, paint worn where it is driven over, cracks that were sealed, coloured surfacing before crossings.
import { across, approaches, atJunction, inCrossing, openApproach } from "../../src/crosswalks.ts";
import { promenadeWidth } from "../../src/promenade.ts";
import { cells, fractal, noise } from "@threert/sculpt";
import { ramp } from "./craft.ts";
import { Dice, type City, type Prop, type Tile } from "./data.ts";
import { snap } from "./cut.ts";

type Pt = [number, number]; type Edge = { name?: string; a: number; b: number; highway: string; oneway: number; lanes: number | null; flyover: number; tunnel: number; layer: number; pts: number[] };
type Piece = { a: Pt; b: Pt; edge: Edge; id: number; /** Metres of carriageway to its left and right. */ left: number; right: number; /** Where its lanes meet, in metres to its right. */ cuts: number[]; /** Metres from the start of the edge. */ s: number; length: number };
type Net = { grid: Map<string, Piece[]>; stops: Set<number>; edges: Edge[] };
const G = 16, nets = new WeakMap<City, Net>(), lanesOnFoot = new WeakMap<City, Net>(), key = (x: number, z: number) => `${Math.floor(x / G)},${Math.floor(z / G)}`;
/** The streets that are driven on, or those that are closed to cars (tools/walks.mjs). */
function net(city: City, feet = false): Net {
  const all = feet ? lanesOnFoot : nets, had = all.get(city); if (had) return had; const grid = new Map<string, Piece[]>(), stops = new Set<number>(), edges: Edge[] = []; let base = 0;
  const add = (edge: Edge) => {
    const id = edges.push(edge) - 1, { pts } = edge; let length = 0; for (let i = 3; i < pts.length; i += 3) length += Math.hypot(pts[i] - pts[i - 3], pts[i + 2] - pts[i - 1]); let s = 0;
    for (let i = 3; i < pts.length; i += 3) { const a: Pt = [pts[i - 3], pts[i - 1]], c: Pt = [pts[i], pts[i + 2]], L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(1, Math.ceil(L / 12)); for (let k = 0; k < n; k++) { const at = (f: number): Pt => [a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f], p: Piece = { a: at(k / n), b: at((k + 1) / n), edge, id, left: -1, right: -1, cuts: [], s: s + L * k / n, length }; const seen = new Set<string>(); for (let q = 0; q <= 4; q++) { const [x, z] = at((k + q / 4) / n), g = key(x, z); if (seen.has(g)) continue; seen.add(g); const l = grid.get(g); if (l) l.push(p); else grid.set(g, [p]); } } s += L; }
  };
  if (feet) for (const { ways } of city.read("walks.json") as { ways: { name: string | null; pts: number[] }[] }[]) for (const w of ways) { const pts: number[] = []; for (let i = 0; i < w.pts.length; i += 2) pts.push(w.pts[i], 0, w.pts[i + 1]); base -= 2; add({ a: base, b: base + 1, highway: "pedestrian", oneway: 0, lanes: null, flyover: 0, tunnel: 0, layer: 0, name: w.name ?? undefined, pts }); }
  else for (const r of city.read("roads.json") as { nodes: number[][]; edges: Edge[]; signals: number[] }[]) {
    for (const n of r.signals) stops.add(n + base);
    for (const e of r.edges) if (!(e.flyover || e.tunnel || /footway|path|steps|cycleway|pedestrian|corridor/.test(e.highway))) add({ ...e, a: e.a + base, b: e.b + base });
    base += r.nodes.length;
  }
  const o = { grid, stops, edges }; all.set(city, o); return o;
}
/** The pieces of streets round a place. */
export function pieces(city: City, x: number, z: number, r: number): Piece[] { const out = new Set<Piece>(); for (const { grid } of [net(city), net(city, true)]) for (let j = Math.floor((z - r) / G); j <= Math.floor((z + r) / G); j++) for (let i = Math.floor((x - r) / G); i <= Math.floor((x + r) / G); i++) for (const p of grid.get(`${i},${j}`) ?? []) out.add(p); return [...out]; }
/** The ground of the lanes on foot: strips along them, wider than they are. They are paved, not tarred. */
export function malls(city: City, x0: number, z0: number, x1: number, z1: number): { ring: Pt[]; at: [number, number] }[] {
  const { grid } = net(city, true), seen = new Set<Piece>(), out: { ring: Pt[]; at: [number, number] }[] = [], W = promenadeWidth, M = 14;
  for (let j = Math.floor((z0 - M) / G); j <= Math.floor((z1 + M) / G); j++) for (let i = Math.floor((x0 - M) / G); i <= Math.floor((x1 + M) / G); i++) for (const p of grid.get(`${i},${j}`) ?? []) {
    if (seen.has(p)) continue; seen.add(p); const l = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) || 1, tx = (p.b[0] - p.a[0]) / l, tz = (p.b[1] - p.a[1]) / l, e0 = p.s < 0.01 ? -1.5 : 2, e1 = p.s + l > p.length - 0.01 ? -1.5 : 2, P = (s: number, u: number): Pt => [p.a[0] + tx * s - tz * u, p.a[1] + tz * s + tx * u]; if (l + e0 + e1 < 0.5) continue; out.push({ ring: [P(-e0, -W), P(l + e1, -W), P(l + e1, W), P(-e0, W)], at: [p.id, p.s] });
  }
  return out;
}
/** The painted quads of a tile, by their middle lines. */
type Bar = { a: Pt; b: Pt; w: number; l: number; fixed?: boolean };
/** Transverse bars and stop lines use the same reference frame as the walking simulation. */
export function surveyedBars(x0: number, z0: number, size: number) {
  const out: Bar[] = [];
  const add = (a: Pt, b: Pt, w: number) => {
    // A stripe can cross a tile seam. Its midpoint owns the whole stripe.
    const x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2;
    if (x >= x0 && z >= z0 && x < x0 + size && z < z0 + size)
      out.push({ a, b, w, l: Math.hypot(a[0] - b[0], a[1] - b[1]), fixed: true });
  };
  for (const j of approaches) {
    const [x, z, x1, z1] = j.extent;
    if (x >= x0 + size || z >= z0 + size || x1 < x0 || z1 < z0) continue;
    for (const p of j.paths) for (let i = 0; i < p.bars; i++) {
      const s = p.length * i / (p.bars - 1);
      add(across(p, s, -p.width / 2), across(p, s, p.width / 2), p.paint);
    }
    for (const line of j.lines) add(...line);
  }
  return out;
}
const bars = new WeakMap<Tile, Bar[]>();
function painted(city: City, t: Tile): Bar[] {
  let list = bars.get(t); if (list) return list; list = []; for (const a of t.areas) if (a.kind === 9) for (const p of a.polygons) {
    const r = p[0]; if (p.length !== 1 || r.length !== 8) continue; const q: Pt[] = [0, 2, 4, 6].map(k => [r[k], r[k + 1]]), l = (i: number, j: number) => Math.hypot(q[i][0] - q[j][0], q[i][1] - q[j][1]), mid = (i: number, j: number): Pt => [(q[i][0] + q[j][0]) / 2, (q[i][1] + q[j][1]) / 2];
    list.push(l(0, 1) > l(1, 2) ? { a: mid(3, 0), b: mid(1, 2), w: l(1, 2), l: l(0, 1) } : { a: mid(0, 1), b: mid(2, 3), w: l(0, 1), l: l(1, 2) });
  }
  // Discard inferred narrow stripes and stop lines through the diagonal. Keep the
  // incoming lane-lines outside the crossing even if they share the source tile.
  const size = city.manifest.tileSize;
  list = list.filter(o => {
    const x = (o.a[0] + o.b[0]) / 2, z = (o.a[1] + o.b[1]) / 2;
    return !atJunction(x, z) || (o.w < SLIM && !openApproach(x, z, 0.4, 0.3));
  });
  list.push(...surveyedBars(t.tx * size, t.tz * size, size));
  bars.set(t, list); return list;
}
const SLIM = 0.34;
/** Where the carriageway ends on both sides, and between which lines its lanes run: as painted, or evenly where nothing is. */
function measured(city: City, p: Piece) {
  if (p.left >= 0) return; const mx = (p.a[0] + p.b[0]) / 2, mz = (p.a[1] + p.b[1]) / 2, l = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) || 1, tx = (p.b[0] - p.a[0]) / l, tz = (p.b[1] - p.a[1]) / l, rx = -tz, rz = tx, out = (s: number) => { let d = 0; while (d < 16 && city.onRoad(mx + rx * s * (d + 0.4), mz + rz * s * (d + 0.4))) d += 0.4; return d; };
  p.right = out(1); p.left = out(-1); const at: number[] = [];
  for (const t of city.around(mx, mz, mx, mz, 16)) for (const { a, b, w } of painted(city, t)) { if (w >= SLIM) continue; const ta = (a[0] - mx) * tx + (a[1] - mz) * tz, tb = (b[0] - mx) * tx + (b[1] - mz) * tz, ua = (a[0] - mx) * rx + (a[1] - mz) * rz, ub = (b[0] - mx) * rx + (b[1] - mz) * rz; if (Math.min(ta, tb) > 5.6 || Math.max(ta, tb) < -5.6 || Math.abs(ub - ua) > Math.abs(tb - ta) * 0.4) continue; const u = ua + (ub - ua) * Math.min(1, Math.max(0, -ta / (tb - ta))); if (u > -p.left && u < p.right) at.push(u); }
  at.sort((a, b) => a - b); const own: number[] = []; for (const u of at) if (!own.length || u - own[own.length - 1] > 1.5) own.push(u);
  let from = -p.left + 0.4, to = p.right - 0.4; if (own.length && own[0] - from < 1.6) from = own.shift()!; if (own.length && to - own[own.length - 1] < 1.6) to = own.pop()!;
  const cuts = [from]; for (const u of [...own, to]) { const w = u - cuts[cuts.length - 1], n = w > 5.6 ? Math.round(w / 3.3) : 1, f = cuts[cuts.length - 1]; for (let k = 1; k <= n; k++) cuts.push(f + w * k / n); } p.cuts = cuts;
}
/** The lanes that one drives in along the edge (`way` 1) or against it, from the kerb to the middle: where each lies, in metres to the right of the edge, and its width. */
function lanes(p: Piece, way: number): { u: number; w: number }[] {
  const c = p.cuts, n = c.length - 1, all = Array.from({ length: n }, (_, i) => ({ u: (c[i] + c[i + 1]) / 2, w: c[i + 1] - c[i] })); if (p.edge.oneway) return way > 0 ? all : []; const mid = (c[0] + c[n]) / 2; let m = 0; for (let i = 0; i <= n; i++) if (Math.abs(c[i] - mid) < Math.abs(c[m] - mid)) m = i; return way > 0 ? all.slice(0, m) : all.slice(m).reverse();
}
export type Lane = { /** 0 to 1 across the lane, and its width in metres. */ f: number; w: number; /** Metres to the next lights, whichever way one drives. */ stop: number; /** Metres to the edge of the carriageway. */ edge: number; busy: number; piece: Piece; /** Metres from the start of the street. */ s: number };
/** How much is driven on a street, 0 to 1. */
const traffic = (e: Edge) => /trunk|primary|secondary/.test(e.highway) ? 1 : /tertiary/.test(e.highway) ? 0.8 : /unclassified/.test(e.highway) ? 0.55 : 0.35;
/** The lane that a place lies in. */
export function laneAt(city: City, x: number, z: number): Lane | undefined {
  const { grid, stops } = net(city); let best: Piece | undefined, d = 14, u = 0, t = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const p of grid.get(key(x + i * G, z + j * G)) ?? []) { const dx = p.b[0] - p.a[0], dz = p.b[1] - p.a[1], l = Math.hypot(dx, dz) || 1, a = Math.min(l, Math.max(0, ((x - p.a[0]) * dx + (z - p.a[1]) * dz) / l)), ex = x - p.a[0] - dx / l * a, ez = z - p.a[1] - dz / l * a, e = Math.hypot(ex, ez) + (p.edge.lanes && p.edge.lanes > 2 ? -0.5 : 0); if (e < d) { d = e; best = p; u = (-ex * dz + ez * dx) / l; t = a; } }
  if (!best) return undefined; measured(city, best); if (best.left + best.right < 2) return undefined; const c = best.cuts; let i = 0; while (i < c.length - 2 && u > c[i + 1]) i++;
  const w = Math.max(0.5, c[i + 1] - c[i]), s = best.s + t, e = best.edge, busy = traffic(e);
  return { f: (u - c[i]) / w, w, stop: Math.min(stops.has(e.b) ? best.length - s : 99, stops.has(e.a) ? s : 99), edge: Math.min(u + best.left, best.right - u), busy, piece: best, s };
}

/** The streets that meet at a node. */
const crossed = new WeakMap<City, Map<number, Edge[]>>();
function meets(city: City, node: number): Edge[] { let m = crossed.get(city); if (!m) { crossed.set(city, m = new Map()); for (const e of net(city).edges) for (const n of [e.a, e.b]) { const l = m.get(n); if (l) l.push(e); else m.set(n, [e]); } } return m.get(node) ?? []; }
const heading = (e: Edge, node: number): Pt => { const n = e.pts.length, [i, j] = e.a === node ? [0, 3] : [n - 3, n - 6], x = e.pts[j] - e.pts[i], z = e.pts[j + 2] - e.pts[i + 2], l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
/** Metres to the middle of the next street that goes another way and is as busy, 99 for far: a junction, or a bend where one street becomes another. */
function toCrossing(city: City, x: number, z: number, l: Lane): number {
  const { grid } = net(city), o = l.piece, ol = Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1]) || 1, ox = (o.b[0] - o.a[0]) / ol, oz = (o.b[1] - o.a[1]) / ol; let best = 99;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const p of grid.get(key(x + i * G, z + j * G)) ?? []) { if (traffic(p.edge) < l.busy - 0.25) continue; const dx = p.b[0] - p.a[0], dz = p.b[1] - p.a[1], L = Math.hypot(dx, dz) || 1; if (Math.abs(dx * ox + dz * oz) / L > 0.88) continue; const t = Math.min(1, Math.max(0, ((x - p.a[0]) * dx + (z - p.a[1]) * dz) / L / L)); best = Math.min(best, Math.hypot(x - p.a[0] - dx * t, z - p.a[1] - dz * t)); }
  return best;
}

/** How the surface is at a place: `by` darkens or lightens it, `dust` is what lies on it. `use`, 0 to 1: how much is driven there, most
 *  before lights; `off`: metres from the middle of the lane. The shader puts wheel tracks and oil where they say (src/asphalt.ts). */
export function tar(city: City, x: number, z: number): { by: number; dust: number; use: number; off: number; tracks: number; lane?: Lane } {
  const lane = laneAt(city, x, z), blotch = fractal(x * 0.12, z * 0.12, 1.7, 3), old = noise(x * 0.021, z * 0.021, 5.1) * 0.5 + 0.5; let dust = 0, use = 0, off = 2, tracks = 0;
  if (lane) {
    // Wheels run some 0.75 m to either side of the middle of a lane, never quite in the same place.
    const m = Math.abs((lane.f - 0.5) * lane.w + 0.16 * noise(x * 0.07, z * 0.07, 9)), near = lane.stop < 40 ? 1 - lane.stop / 40 : 0, free = ramp(4, 13, toCrossing(city, x, z, lane));
    off = m; use = lane.busy * (0.62 + 0.38 * near) * free; tracks = Math.exp(-(((m - 0.76) / 0.26) ** 2)) * lane.busy * (0.3 + 0.7 * free);
    dust = [[0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].some(([u, v]) => !city.onRoad(x + u, z + v)) ? ramp(1.1, 0.35, lane.edge) * (0.5 + 0.5 * noise(x * 0.7, z * 0.7, 8)) : 0;
  }
  return { by: 1 + 0.2 * blotch + 0.16 * (old - 0.5), dust, use, off, tracks, lane };
}
/** How far paint has gone at a place, 0 new to 1. Streets are painted anew in some years, whole lengths at a time. */
export function worn(city: City, x: number, z: number, more = 0): number {
  const t = tar(city, x, z), age = noise(x * 0.013, z * 0.013, 12.3) * 0.5 + 0.5, spot = fractal(x * 0.55, z * 0.55, 6.1, 3) * 0.5 + 0.5, use = 0.07 + age * age * 0.42 + t.tracks * (0.2 + 0.4 * age + 0.25 * spot) + ramp(0.45, 0.85, spot) * (0.08 + 0.24 * age) + more;
  // An exposed stripe wears in patches. Near the landings, soles take
  // aggregate out of the paint as well as tyres in the vehicle tracks.
  const paths = atJunction(x, z)?.paths;
  let foot = 0;
  if (paths) for (const p of paths) {
    if (!inCrossing(p, x, z, 0.06, 0.06)) continue;
    const u = x - p.a[0], v = z - p.a[1], side = Math.abs(v * p.dx - u * p.dz);
    const along = u * p.dx + v * p.dz, end = Math.min(along, p.length - along);
    const soles = ramp(p.width * 0.5, p.width * 0.12, side) * (1 - 0.54 * ramp(0, 6, end));
    const patches = ramp(0.24, 0.81, spot);
    foot = Math.max(foot, (0.26 + 0.27 * soles + t.tracks * 0.33) * patches);
  }
  // Before a mark is no longer to be read it is painted over.
  return Math.max(0.05, 0.6 * (1 - Math.exp(-use / 0.52)) + foot * 0.52);
}

const k0 = (p: Pt) => `${Math.floor(p[0] / 8)},${Math.floor(p[1] / 8)}`;
/** The lines along the lanes, near a box, each in one curve. The map's ways step aside where lanes begin or a bridge comes; paint does not. */
export function lines(city: City, x0: number, z0: number, x1: number, z1: number): [Pt, Pt, Pt, Pt][] {
  const M = 64, list: Bar[] = []; for (const t of city.around(x0, z0, x1, z1, M)) for (const o of painted(city, t)) if (Math.max(o.a[0], o.b[0]) > x0 - M && Math.min(o.a[0], o.b[0]) < x1 + M && Math.max(o.a[1], o.b[1]) > z0 - M && Math.min(o.a[1], o.b[1]) < z1 + M) list.push(o);
  // Pieces that follow each other, across the gaps of a broken line as well.
  const slim = list.filter(o => !o.fixed && o.w < SLIM && o.l > 0.5), wide = new Map<string, Bar[]>(); for (const o of list) if (o.w >= SLIM && o.l > 1.5) { const q = k0([(o.a[0] + o.b[0]) / 2, (o.a[1] + o.b[1]) / 2]), g = wide.get(q); if (g) g.push(o); else wide.set(q, [o]); }
  // The stripes of a crossing lie along the way that the line goes.
  const crossed = (p: Pt, d: Pt) => { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const o of wide.get(k0([p[0] + i * 8, p[1] + j * 8])) ?? []) { const ux = (o.b[0] - o.a[0]) / o.l, uz = (o.b[1] - o.a[1]) / o.l; if (Math.abs(ux * d[0] + uz * d[1]) < 0.6) continue; const x = p[0] - o.a[0], z = p[1] - o.a[1], a = x * ux + z * uz; if (a > -1.2 && a < o.l + 1.2 && Math.abs(x * uz - z * ux) < 1.1) return true; } return false; };
  const used = new Set<object>(), out: [Pt, Pt, Pt, Pt][] = [], ends = new Map<string, { o: typeof list[number]; end: 0 | 1 }[]>(), H = 10, k = (p: Pt) => `${Math.floor(p[0] / H)},${Math.floor(p[1] / H)}`;
  const put = (o: typeof list[number]) => { const l = Math.hypot(o.b[0] - o.a[0], o.b[1] - o.a[1]) || 1, nx = -(o.b[1] - o.a[1]) / l * o.w / 2, nz = (o.b[0] - o.a[0]) / l * o.w / 2; out.push([[o.a[0] + nx, o.a[1] + nz], [o.b[0] + nx, o.b[1] + nz], [o.b[0] - nx, o.b[1] - nz], [o.a[0] - nx, o.a[1] - nz]]); };
  for (const o of list) if (!slim.includes(o)) put(o);
  for (const o of slim) for (const [p, end] of [[o.a, 0], [o.b, 1]] as const) { const g = ends.get(k(p)); if (g) g.push({ o, end }); else ends.set(k(p), [{ o, end }]); }
  const follow = (p: Pt, d: Pt) => { let best: { o: typeof list[number]; end: 0 | 1 } | undefined, cost = 11; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const q of ends.get(k([p[0] + i * H, p[1] + j * H])) ?? []) { if (used.has(q.o)) continue; const at = q.end ? q.o.b : q.o.a, to = q.end ? q.o.a : q.o.b, l = Math.hypot(to[0] - at[0], to[1] - at[1]) || 1, turn = ((to[0] - at[0]) * d[0] + (to[1] - at[1]) * d[1]) / l; if (turn < 0.86) continue; const x = at[0] - p[0], z = at[1] - p[1], along = x * d[0] + z * d[1], aside = Math.abs(x * d[1] - z * d[0]); if (along < -0.3 || aside > 0.35 + along * 0.36) continue; const c = along + aside * 3; if (c < cost) { cost = c; best = q; } } return best; };
  for (const start of slim) {
    if (used.has(start)) continue; used.add(start); const chain: { a: Pt; b: Pt; w: number }[] = [start];
    for (const back of [false, true]) for (;;) { const last = back ? chain[0] : chain[chain.length - 1], p = back ? last.a : last.b, o = back ? last.b : last.a, far0 = (() => { let i = back ? 0 : chain.length - 1, q = o; while (i >= 0 && i < chain.length) { q = back ? chain[i].b : chain[i].a; if (Math.hypot(p[0] - q[0], p[1] - q[1]) > 9) break; i += back ? 1 : -1; } return q; })(), l = Math.hypot(p[0] - far0[0], p[1] - far0[1]) || 1, n = follow(p, [(p[0] - far0[0]) / l, (p[1] - far0[1]) / l]); if (!n) break; used.add(n.o); const [near, far] = n.end ? [n.o.b, n.o.a] : [n.o.a, n.o.b]; if (back) chain.unshift({ a: far, b: near, w: n.o.w }); else chain.push({ a: near, b: far, w: n.o.w }); }
    // Smoothed by the metre, the ends held where they are.
    const pts: Pt[] = [], marks: [number, number, number][] = [], at: number[] = []; let s = 0; const add = (p: Pt) => { const l = pts[pts.length - 1]; if (l) s += Math.hypot(p[0] - l[0], p[1] - l[1]); pts.push(p); at.push(s); }; const gap = (i: number) => i < 0 || i + 1 >= chain.length ? 99 : Math.hypot(chain[i + 1].a[0] - chain[i].b[0], chain[i + 1].a[1] - chain[i].b[1]), len = (c: { a: Pt; b: Pt }) => Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]), full = (i: number) => { let l = len(chain[i]); for (let j = i; gap(j - 1) < 0.4; j--) l += len(chain[j - 1]); for (let j = i; gap(j) < 0.4; j++) l += len(chain[j + 1]); return l > 9; };
    for (const [i, c] of chain.entries()) { const e = s; add(c.a); if (i && s - e > 0.4 && s - e < 12 && full(i - 1) && full(i)) marks.push([e, s, c.w]); const f = s; add(c.b); marks.push([f, s, c.w]); }
    const n = Math.max(2, Math.ceil(s)), raw = (q: number): Pt => { const c = Math.min(s, Math.max(0, q)); let i = 1; while (i < at.length - 1 && at[i] < c) i++; const f = at[i] > at[i - 1] ? (c - at[i - 1]) / (at[i] - at[i - 1]) : 0; return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f]; }, rough = Array.from({ length: n + 1 }, (_, i) => raw(s * i / n)), fine = rough.map((p, i): Pt => {
      // A straight line fitted to what lies within some metres; at the ends to one side of them.
      const R = 18, a = Math.max(-R, -i), c = Math.min(R, n - i); let g = 0, t = 0, tt = 0, x = 0, z = 0, tx = 0, tz = 0; for (let j = a; j <= c; j++) { const w = Math.exp(-((j / 9) ** 2)), q = rough[i + j]; g += w; t += w * j; tt += w * j * j; x += w * q[0]; z += w * q[1]; tx += w * j * q[0]; tz += w * j * q[1]; }
      const det = g * tt - t * t; return det < 1e-6 ? p : [(x * tt - tx * t) / det, (z * tt - tz * t) / det]; });
    const where = (q: number): Pt => { const f = Math.min(n - 1e-6, Math.max(0, q / s * n)), i = Math.floor(f), t = f - i; return [fine[i][0] + (fine[i + 1][0] - fine[i][0]) * t, fine[i][1] + (fine[i + 1][1] - fine[i][1]) * t]; };
    const side = (q: number, w: number): [Pt, Pt] => { const p = where(q), a = where(q - 0.6), c = where(q + 0.6), l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, nx = -(c[1] - a[1]) / l * w / 2, nz = (c[0] - a[0]) / l * w / 2; return [[p[0] + nx, p[1] + nz], [p[0] - nx, p[1] - nz]]; };
    // None on a crossing, nor beyond one towards the junction.
    const shut = Array.from({ length: n + 1 }, (_, i) => { const p = fine[i], a = fine[Math.max(0, i - 1)], c = fine[Math.min(n, i + 1)], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1; return crossed(p, [(c[0] - a[0]) / l, (c[1] - a[1]) / l]); }), first = shut.indexOf(true), final = shut.lastIndexOf(true); if (first >= 0) { if (first < 16) shut.fill(true, 0, first); if (n - final < 16) shut.fill(true, final); if (shut.every(v => v)) continue; }
    const free = (q: number) => !shut[Math.min(n, Math.max(0, Math.round(q / s * n)))];
    for (const [f, e, w] of marks) { const m = Math.max(1, Math.round((e - f) / 1.2)); for (let i = 0; i < m; i++) { if (!free(f + (e - f) * (i + 0.5) / m)) continue; const [a, d] = side(f + (e - f) * i / m, w), [b, c] = side(f + (e - f) * (i + 1) / m, w); out.push([a, b, c, d]); } }
  }
  return out;
}

/** Cracks that were filled, as bands of two hands' width at most: along the joints of the lanes, and across. */
export function cracks(city: City, x0: number, z0: number, size: number): Pt[][] {
  const d = new Dice(x0, z0, 71), out: Pt[][] = [], n = d.int(8);
  for (let i = 0; i < n * 3; i++) {
    let x = x0 + d.next() * size, z = z0 + d.next() * size; const l = laneAt(city, x, z); if (!l || !city.onRoad(x, z)) continue; const { a, b } = l.piece; let dir = Math.atan2(b[1] - a[1], b[0] - a[0]) + (d.chance(0.6) ? 0 : 1.57) + d.range(-0.15, 0.15); const len = d.range(2, 11), w = d.range(0.012, 0.03), pts: Pt[] = [[x, z]];
    for (let s = 0; s < len; s += 0.45) { dir += d.range(-0.32, 0.32); x += Math.cos(dir) * 0.45; z += Math.sin(dir) * 0.45; if (!city.onRoad(x, z) || x < x0 - 1 || z < z0 - 1 || x > x0 + size + 1 || z > z0 + size + 1) break; pts.push([x, z]); }
    if (pts.length < 4) continue; const L: Pt[] = [], R: Pt[] = []; pts.forEach((p, k) => { const q = pts[Math.min(pts.length - 1, k + 1)], o = pts[Math.max(0, k - 1)], m = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1, e = w * (0.6 + 0.8 * d.next()) * (k && k < pts.length - 1 ? 1 : 0.3), nx = -(q[1] - o[1]) / m * e, nz = (q[0] - o[0]) / m * e; L.push([p[0] + nx, p[1] + nz]); R.push([p[0] - nx, p[1] - nz]); }); out.push([...L, ...R.reverse()]);
  }
  return out;
}

/** Streets whose pieces come near a box, in the order of their numbers. */
function near(city: City, x0: number, z0: number, x1: number, z1: number, M: number): [number, Edge][] { const { grid, edges } = net(city), ids = new Set<number>(); for (let j = Math.floor((z0 - M) / G); j <= Math.floor((z1 + M) / G); j++) for (let i = Math.floor((x0 - M) / G); i <= Math.floor((x1 + M) / G); i++) for (const p of grid.get(`${i},${j}`) ?? []) ids.add(p.id); return [...ids].sort((a, b) => a - b).map(id => [id, edges[id]]); }
const longOf = (e: Edge) => { let l = 0; for (let i = 3; i < e.pts.length; i += 3) l += Math.hypot(e.pts[i] - e.pts[i - 3], e.pts[i + 2] - e.pts[i - 1]); return l; };
/** A strip along a street, from `s0` to `s1`, `u0` to `u1` metres to its right. */
const strip = (e: Edge, L: number, s0: number, s1: number, u0: number, u1: number): Pt[] => { const n = Math.max(1, Math.ceil((s1 - s0) / 4)), a: Pt[] = [], b: Pt[] = []; for (let i = 0; i <= n; i++) { const o = along(e, 1, L - (s0 + (s1 - s0) * i / n)); if (!o) continue; a.push([o.x - o.dz * u0, o.z + o.dx * u0]); b.push([o.x - o.dz * u1, o.z + o.dx * u1]); } return [...a, ...b.reverse()]; };

/** Where a street was laid anew: a lane for the length of some houses, a half of it, or the ditch of a pipe that was dug along it. How old that
 *  is, 0 to 1; whether its edges were sealed. `ends`: the strips of tar along its edges. */
/** The edge of asphalt that was cut out and filled again: a saw runs straight for a while and is set down anew, a finger's breadth off, and here and there
 *  the old road broke away before it. Depends on the place alone, so that a seam goes with its edge. */
export function broken(ring: Pt[], much = 1): Pt[] {
  const out: Pt[] = [], luck = (x: number, z: number, n: number) => { const v = Math.sin(x * 127.1 + z * 311.7 + n * 74.7) * 43758.5453; return v - Math.floor(v); };
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.min(120, Math.floor(l / 0.42)); out.push(p); if (n < 2) return; const nx = (q[1] - p[1]) / l, nz = -(q[0] - p[0]) / l;
    for (let k = 1; k < n; k++) { const t = (k + (luck(p[0] + k, p[1], 1) - 0.5) * 0.7) / n, x = p[0] + (q[0] - p[0]) * t, z = p[1] + (q[1] - p[1]) * t, X = Math.round(x * 2.4), Z = Math.round(z * 2.4), saw = (luck(Math.floor(x / 2.7), Math.floor(z / 2.7), 2) - 0.5) * 0.034, chip = (luck(X, Z, 3) - 0.5) * 0.02, bite = luck(X, Z, 4) > 0.94 ? 0.03 + 0.07 * luck(X, Z, 5) : 0, off = (saw + chip + bite) * much; out.push([snap(x + nx * off), snap(z + nz * off)]); }
  });
  return out;
}
export function renewed(city: City, x0: number, z0: number, x1: number, z1: number): { ring: Pt[]; age: number; seams: Pt[][] }[] {
  const out: { ring: Pt[]; age: number; seams: Pt[][] }[] = [];
  for (const [id, e] of near(city, x0, z0, x1, z1, 8)) {
    const L = longOf(e), d = new Dice(id, Math.round(L * 10), 229), wide = traffic(e) > 0.7;
    for (let s = d.range(-20, 45); s < L; s += d.range(10, wide ? 75 : 50)) {
      const ditch = d.chance(wide ? 0.4 : 0.62), long = ditch ? d.range(9, 60) : d.range(8, 46), s0 = Math.max(0, s), s1 = Math.min(L, s + long), age = d.chance(0.45) ? d.range(0, 0.25) : d.range(0.25, 1), pick = d.next(), pick2 = d.next(), width = d.range(0.7, 1.35), sealed = d.chance(ditch ? 0.6 : 0.4); s += long; if (s1 - s0 < 3) continue;
      const m = along(e, 1, L - (s0 + s1) / 2), l = m && laneAt(city, m.x, m.z); if (!l || l.piece.id !== id) continue; const c = l.piece.cuts, n = c.length - 1, i = Math.min(n - 1, Math.floor(pick * n)), k = Math.min(n, i + (pick2 < 0.7 ? 1 : 2));
      const u0 = ditch ? c[0] + 0.5 + pick * Math.max(0, c[n] - c[0] - width - 1) : c[i], u1 = ditch ? u0 + width : c[k]; if (u1 - u0 < 0.5) continue; const S = 0.026, seams = sealed ? [strip(e, L, s0, s1, u0 - S, u0 + S), strip(e, L, s0, s1, u1 - S, u1 + S), strip(e, L, s0 - S, s0 + S, u0, u1), strip(e, L, s1 - S, s1 + S, u0, u1)] : [];
      out.push({ ring: broken(strip(e, L, s0, s1, u0, u1)), age, seams: seams.map(q => broken(q, 0.8)) });
    }
  }
  return out;
}

/** Rubber that was left by those who braked hard, before lights and now and then between them, and by those who turned. `at`: how much of it is gone at a place, 0 to 1. */
export function rubber(city: City, x0: number, z0: number, x1: number, z1: number): { ring: Pt[]; gone: (x: number, z: number) => number }[] {
  const out: { ring: Pt[]; gone: (x: number, z: number) => number }[] = [], M = 40, { stops } = net(city);
  const add = (line: Pt[], w: number, thin: number, sharp: boolean) => {
    if (line.length < 3 || line.some(([x, z]) => !city.onRoad(x, z)) || !line.some(([x, z]) => x > x0 - 1 && x < x1 + 1 && z > z0 - 1 && z < z1 + 1)) return; const a: Pt[] = [], b: Pt[] = [], n = line.length - 1;
    line.forEach((p, i) => { const q = line[Math.min(n, i + 1)], o = line[Math.max(0, i - 1)], l = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1, g = w / 2 * (i && i < n ? 1 : 0.75), nx = -(q[1] - o[1]) / l * g, nz = (q[0] - o[0]) / l * g; a.push([p[0] + nx, p[1] + nz]); b.push([p[0] - nx, p[1] - nz]); });
    out.push({ ring: [...a, ...b.reverse()], gone: (x, z) => { let best = 9, i = 0; line.forEach((p, k) => { const e = Math.hypot(p[0] - x, p[1] - z); if (e < best) { best = e; i = k; } }); const f = i / n; return Math.min(1, thin + 0.5 * ramp(0.35, 0, f) + (sharp ? 0.25 * ramp(0.93, 1, f) : 0.5 * ramp(0.6, 1, f))); } });
  };
  for (const [id, e] of near(city, x0, z0, x1, z1, M)) {
    const L = longOf(e), busy = traffic(e); if (busy < 0.5 || /* Where the map cuts a crossing into short pieces, all their marks would lie on one heap. */ L < 30) continue;
    for (const way of e.oneway ? [1] : [1, -1]) {
      const d = new Dice(id, way, 233), node = way > 0 ? e.b : e.a, s0 = stops.has(node) ? halt(city, id, way) : undefined, spots: number[] = []; if (s0 !== undefined) for (let i = 0; i < 4; i++) if (d.chance(0.5)) spots.push(s0 + d.range(0.6, 24)); for (let s = d.range(10, 160); s < L - 10; s += d.range(50, 260)) spots.push(s);
      for (const s of spots) {
        const long = d.range(2.2, 12), drift = d.range(-0.05, 0.05), side = d.next(), skew = d.range(-0.25, 0.25), w = d.range(0.13, 0.21), thin = d.range(0.42, 0.66), pair = d.chance(0.75), m = along(e, way, s), l = m && laneAt(city, m.x, m.z); if (!m || !l || l.piece.id !== id || s + long > L) continue; const own = lanes(l.piece, way); if (!own.length) continue; const { u } = own[Math.floor(side * own.length)];
        for (const k of pair ? [-0.74, 0.74] : [d.chance(0.5) ? 0.74 : -0.74]) { const line: Pt[] = [], n = Math.ceil(long / 0.6); for (let i = 0; i <= n; i++) { const q = along(e, way, s + long * (1 - i / n)); if (!q) break; const o = u + skew + k + drift * long * (i / n) ** 2; line.push([q.x - q.dz * o, q.z + q.dx * o]); } add(line, w, thin + d.range(0, 0.1), true); }
      }
      // From this street into the others that meet it there.
      const from = along(e, way, (s0 ?? 7) - 1); if (!from) continue; const N: Pt = way > 0 ? [e.pts[e.pts.length - 3], e.pts[e.pts.length - 1]] : [e.pts[0], e.pts[2]];
      const others = meets(city, node).filter(o => o !== e && traffic(o) >= 0.5 && longOf(o) >= 30); for (const o of others) { const [hx, hz] = heading(o, node), c = d.chance(0.6 / Math.max(1, others.length)), t0 = d.range(0.15, 0.5), t1 = t0 + d.range(0.2, 0.45), ua = d.range(-3, 3), ub = d.range(-3, 3), w = d.range(0.13, 0.2), thin = d.range(0.5, 0.7); if (!c) continue; const [ix, iz] = heading(e, node); if (ix * hx + iz * hz < -0.8) continue;
        const R = 13, a: Pt = [N[0] + ix * R - iz * ua, N[1] + iz * R + ix * ua], b: Pt = [N[0] + hx * R - hz * ub, N[1] + hz * R + hx * ub], at = (t: number): Pt => [a[0] * (1 - t) ** 2 + 2 * N[0] * t * (1 - t) + b[0] * t * t, a[1] * (1 - t) ** 2 + 2 * N[1] * t * (1 - t) + b[1] * t * t], n = 14;
        for (const k of [-0.74, 0.74]) { const line: Pt[] = []; for (let i = 0; i <= n; i++) { const t = t0 + (t1 - t0) * i / n, p = at(t), q = at(t + 0.01), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; line.push([p[0] - (q[1] - p[1]) / l * k, p[1] + (q[0] - p[0]) / l * k]); } add(line, w, thin, false); } }
    }
  }
  return out;
}

/** Metres from the node at one end of a street to the line where one stops before it; none if none is painted. `way`: 1 for who drives along the edge. */
const halts = new WeakMap<City, Map<string, number | undefined>>();
function halt(city: City, id: number, way: number): number | undefined {
  let m = halts.get(city); if (!m) halts.set(city, m = new Map()); const key = `${id},${way}`; if (m.has(key)) return m.get(key); const e = net(city).edges[id], n = e.pts.length, at = (i: number): Pt => way > 0 ? [e.pts[n - 3 - i * 3], e.pts[n - 1 - i * 3]] : [e.pts[i * 3], e.pts[i * 3 + 2]]; let best: number | undefined, s = 0;
  const q0 = at(0), quads: Pt[][] = []; for (const t of city.around(q0[0], q0[1], q0[0], q0[1], 42)) for (const a of t.areas) if (a.kind === 9) for (const p of a.polygons) { const r = p[0]; if (p.length === 1 && r.length === 8 && Math.hypot(r[0] - q0[0], r[1] - q0[1]) < 42) quads.push([0, 2, 4, 6].map(k => [r[k], r[k + 1]] as Pt)); }
  for (let i = 0; i * 3 + 3 < n && s < 40; i++) { const a = at(i), c = at(i + 1), l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, dx = (c[0] - a[0]) / l, dz = (c[1] - a[1]) / l;
    for (const q of quads) { const mx = (q[0][0] + q[2][0]) / 2 - a[0], mz = (q[0][1] + q[2][1]) / 2 - a[1], u = mx * dx + mz * dz, v = -mx * dz + mz * dx; if (u < 0 || u > l || Math.abs(v) > 14) continue; const e1: Pt = [q[1][0] - q[0][0], q[1][1] - q[0][1]], e2: Pt = [q[2][0] - q[1][0], q[2][1] - q[1][1]], l1 = Math.hypot(...e1), l2 = Math.hypot(...e2), [long, L, W] = l1 > l2 ? [e1, l1, l2] : [e2, l2, l1]; if (L < 2.2 || W > 0.7 || W < 0.25 || Math.abs(long[0] * dx + long[1] * dz) / L > 0.35) continue;
      // Seen from the lights outwards, those who come in keep to the right.
      if (!e.oneway && v < 0) continue; if (best === undefined || s + u > best) best = s + u; }
    s += l; }
  m.set(key, best); return best;
}
/** A place on a street: metres from the node at its end, and to the right of its middle for who drives along the edge; and which way that is. */
function along(e: Edge, way: number, s: number): { x: number; z: number; dx: number; dz: number } | undefined {
  const n = e.pts.length, at = (i: number): Pt => way > 0 ? [e.pts[n - 3 - i * 3], e.pts[n - 1 - i * 3]] : [e.pts[i * 3], e.pts[i * 3 + 2]]; for (let i = 0; i * 3 + 3 < n; i++) { const a = at(i), c = at(i + 1), l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (s <= l && l > 0) { const f = s / l; return { x: a[0] + (c[0] - a[0]) * f, z: a[1] + (c[1] - a[1]) * f, dx: (a[0] - c[0]) / l * way, dz: (a[1] - c[1]) / l * way }; } s -= l; } return undefined;
}
/** Arrows and other marks that the map leaves out: which way each lane goes on, before the lights; where one may not turn round, after them. */
export function words(city: City, x0: number, z0: number, x1: number, z1: number): Prop[] {
  const { edges, stops, grid } = net(city), out: Prop[] = [], ids = new Set<number>(), M = 70; for (let j = Math.floor((z0 - M) / G); j <= Math.floor((z1 + M) / G); j++) for (let i = Math.floor((x0 - M) / G); i <= Math.floor((x1 + M) / G); i++) for (const p of grid.get(`${i},${j}`) ?? []) ids.add(p.id);
  const had: Prop[] = city.around(x0, z0, x1, z1, 24).flatMap(t => t.props.filter(p => p.kind === 5)), put = (x: number, z: number, dx: number, dz: number, variant: number) => { if (x < x0 || x >= x1 || z < z0 || z >= z1 || had.some(p => Math.hypot(p.x - x, p.z - z) < 7) || out.some(p => Math.hypot(p.x - x, p.z - z) < 1.6)) return; for (const [a, c] of [[0, 2.8], [0, -2.8], [0.8, 0], [-0.8, 0]]) if (!city.onRoad(x + dx * c - dz * a, z + dz * c + dx * a)) return; out.push({ kind: 5, variant, rot: Math.atan2(dx, dz), x, z, scale: 1 }); };
  for (const id of [...ids].sort((a, b) => a - b)) { const e = edges[id]; for (const way of e.oneway ? [1] : [1, -1]) {
    if (!stops.has(way > 0 ? e.b : e.a)) continue; const s0 = halt(city, id, way); if (s0 === undefined) continue; const d = new Dice(id, way, 29);
    for (const s of [s0 + 8, s0 + 34]) { const a = along(e, way, s); if (!a) continue; const l = laneAt(city, a.x, a.z); if (!l || l.piece.id !== id) continue; const all = lanes(l.piece, way), n = all.length; if (n < 2 && l.piece.left + l.piece.right < 8) continue;
      // From the kerb to the middle.
      all.forEach(({ u, w }, i) => { if (w > 2.1 && w < 5) put(a.x - a.dz * u, a.z + a.dx * u, a.dx * way, a.dz * way, n === 1 ? 0 : i === 0 ? 3 : i === n - 1 ? 2 : 0); }); }
    if (e.oneway || !d.chance(0.55)) continue; const a = along(e, way, s0 + 9), l = a && laneAt(city, a.x, a.z); if (!a || !l || l.piece.id !== id || l.piece.cuts.length < 4) continue;
    // The lane next to the middle, on the way out.
    const u = lanes(l.piece, -way).at(-1)?.u; if (u !== undefined) put(a.x - a.dz * u, a.z + a.dx * u, -a.dx * way, -a.dz * way, 20 + d.int(3));
  } }
  return out;
}

/** Red surfacing in the lane at the kerb before some of the lights of wider streets. */
export function coloured(city: City, x0: number, z0: number, x1: number, z1: number): Pt[][] {
  const { edges, stops } = net(city), out: Pt[][] = [], { grid } = net(city), seen = new Set<Piece>();
  for (let j = Math.floor((z0 - 40) / G); j <= Math.floor((z1 + 40) / G); j++) for (let i = Math.floor((x0 - 40) / G); i <= Math.floor((x1 + 40) / G); i++) for (const p of grid.get(`${i},${j}`) ?? []) {
    if (seen.has(p)) continue; seen.add(p); const e = p.edge; if ((e.lanes ?? 0) < 3 || p.length < 26) continue; measured(city, p); const l = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) || 1, tx = (p.b[0] - p.a[0]) / l, tz = (p.b[1] - p.a[1]) / l;
    for (const way of e.oneway ? [1] : [1, -1]) { const node = way > 0 ? e.b : e.a; if (!stops.has(node)) continue; const d = new Dice(p.id, way, 13); if (!d.chance(0.6)) continue; const f = halt(city, p.id, way); if (f === undefined) continue; const t = f + d.range(9, 24);
      // Seen by who drives: the lane at the left kerb.
      const s0 = way > 0 ? p.length - t : f, s1 = way > 0 ? p.length - f : t, a = Math.max(s0, p.s) - p.s, c = Math.min(s1, p.s + l) - p.s; if (c - a < 0.05) continue; const lane = lanes(p, way)[0]; if (!lane || lane.w > 5) continue; const u0 = lane.u - lane.w / 2 + 0.1, u1 = lane.u + lane.w / 2 - 0.1, P = (s: number, u: number): Pt => [p.a[0] + tx * s - tz * u, p.a[1] + tz * s + tx * u]; out.push([P(a, u0), P(c, u0), P(c, u1), P(a, u1)]); }
  }
  void edges; return out;
}
void cells;

/** One side of a street, for who drives along it with the kerb on the left (on the right of a one-way street if `right`). */
export type Side = { edge: Edge; right: boolean; length: number; /** Of the carriageway. */ wide: number; busy: number; /** Lights at its start and its end. */ from: boolean; to: boolean; /** Metres from its end to the line where one stops. */ halt?: number; /** How many streets meet at its end, and whether a busier one is among them. */ meets: number; gives: boolean; /** Whether a busier one is where it starts. */ opens: boolean; dice: Dice;
  /** The kerb, metres from the start: the way one drives, and the way to the pavement. Nothing where the street is not near. */ at: (s: number) => Kerb | undefined };
export type Kerb = { x: number; z: number; dx: number; dz: number; ox: number; oz: number };
const rank = (e: Edge) => /pedestrian/.test(e.highway) ? 0.5 : /trunk|primary/.test(e.highway) ? 1 : /secondary/.test(e.highway) ? 0.9 : /tertiary/.test(e.highway) ? 0.8 : /unclassified/.test(e.highway) ? 0.55 : /residential/.test(e.highway) ? 0.4 : 0.2;
const joints = new WeakMap<City, Map<number, Edge[]>>();
/** Every street that begins or ends at a crossing. */
function joined(city: City): Map<number, Edge[]> { let nodes = joints.get(city); if (!nodes) { joints.set(city, nodes = new Map()); for (const e of net(city).edges) for (const n of [e.a, e.b]) { const l = nodes.get(n); if (l) l.push(e); else nodes.set(n, [e]); } } return nodes; }
/** The streets that a lane on foot meets where it ends. */
function met(city: City, x: number, z: number): Edge[] { const { grid } = net(city), out = new Set<Edge>(), R = 9; for (let j = Math.floor((z - R) / G); j <= Math.floor((z + R) / G); j++) for (let i = Math.floor((x - R) / G); i <= Math.floor((x + R) / G); i++) for (const p of grid.get(`${i},${j}`) ?? []) { const dx = p.b[0] - p.a[0], dz = p.b[1] - p.a[1], f = Math.min(1, Math.max(0, ((x - p.a[0]) * dx + (z - p.a[1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(p.a[0] + dx * f - x, p.a[1] + dz * f - z) < R) out.add(p.edge); } return [...out]; }
export function sides(city: City, x0: number, z0: number, x1: number, z1: number, M = 34, feet = false): Side[] {
  const { grid, stops, edges } = net(city, feet), near = new Map<number, Set<Piece>>(), out: Side[] = [], nodes = joined(city);
  for (let j = Math.floor((z0 - M) / G); j <= Math.floor((z1 + M) / G); j++) for (let i = Math.floor((x0 - M) / G); i <= Math.floor((x1 + M) / G); i++) for (const p of grid.get(`${i},${j}`) ?? []) { const l = near.get(p.id); if (l) l.add(p); else near.set(p.id, new Set([p])); }
  for (const id of [...near.keys()].sort((a, b) => a - b)) { const edge = edges[id], own = [...near.get(id)!].sort((a, b) => a.s - b.s), { length } = own[0], n = edge.pts.length, busy = rank(edge); for (const p of own) if (!feet) measured(city, p); const mid = own[own.length >> 1], wide = feet ? 6 : mid.left + mid.right; if (wide < 2.5) continue;
    for (const [way, right] of (edge.oneway ? [[1, false], [1, true]] : [[1, false], [-1, false]]) as [number, boolean][]) {
      const end = way > 0 ? edge.b : edge.a, start = way > 0 ? edge.a : edge.b, last = (v: number): Pt => [edge.pts[v * (n - 3)], edge.pts[v * (n - 3) + 2]], there = feet ? met(city, ...last(way > 0 ? 1 : 0)) : nodes.get(end)!, before = feet ? met(city, ...last(way > 0 ? 0 : 1)) : nodes.get(start)!, at = (s: number): Kerb | undefined => {
        const e = way > 0 ? s : length - s, p = own.find(p => e >= p.s - 1e-6 && e <= p.s + Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) + 1e-6); if (!p) return undefined; const l = Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1]) || 1, tx = (p.b[0] - p.a[0]) / l, tz = (p.b[1] - p.a[1]) / l, x = p.a[0] + tx * (e - p.s), z = p.a[1] + tz * (e - p.s), dx = tx * way, dz = tz * way, k = right ? -1 : 1, ox = dz * k, oz = -dx * k;
        let d = 0; if (!city.onRoad(x, z)) { /* A lane that is paved from house to house: something can stand a step before the walls. */ if (!feet || city.buildingAt(x, z)) return undefined; while (d < 7 && !city.buildingAt(x + ox * (d + 0.2), z + oz * (d + 0.2))) d += 0.2; return d >= 7 || d < 1.4 ? undefined : { x: x + ox * (d - 0.9), z: z + oz * (d - 0.9), dx, dz, ox, oz }; } while (d < 16 && city.onRoad(x + ox * (d + 0.4), z + oz * (d + 0.4))) d += 0.4; for (let h = 0.2; h > 0.02; h /= 2) if (city.onRoad(x + ox * (d + h), z + oz * (d + h))) d += h; return d >= 16 ? undefined : { x: x + ox * d, z: z + oz * d, dx, dz, ox, oz };
      };
      out.push({ edge, right, length, wide, busy, from: stops.has(start), to: stops.has(end), halt: right || feet ? undefined : halt(city, id, way), meets: there.length, gives: there.some(e => feet || rank(e) > busy + 0.1), opens: before.some(e => feet || rank(e) > busy + 0.1), at, dice: new Dice(Math.round(edge.pts[way > 0 ? 0 : n - 3]), Math.round(edge.pts[way > 0 ? 2 : n - 1]), Math.round(length), (way > 0 ? 1 : 2) + (right ? 2 : 0)) });
    }
  }
  return out;
}
/** Whether the white bars of a crossing for walkers are near. */
export function zebra(city: City, x: number, z: number, r: number): boolean { for (const t of city.around(x - r, z - r, x + r, z + r, 6)) for (const { a, b, w } of painted(city, t)) { if (w < SLIM || w > 0.7) continue; const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1, f = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / l)); if (Math.hypot(a[0] + dx * f - x, a[1] + dz * f - z) < r) return true; } return false; }
