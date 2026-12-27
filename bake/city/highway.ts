// Elevated roads: the expressways that run over the city's streets and canals. A deck of concrete between its parapets, on
// girders of steel, on piers that stand where the street below leaves them room.
import { layer, MARKING } from "../layers.ts";
import { look, type Builder, type Look, type V3 } from "./build.ts";
import { CELL, Dice, ISLAND, RAIL, ROAD, type City } from "./data.ts";

/** A place on a road: the middle of its surface, the way to its right, and how far it reaches. */
type Post = { x: number; y: number; z: number; rx: number; rz: number; s: number; left: number; right: number; /** Nothing comes next on that side. */ openL: boolean; openR: boolean; /** Traffic the other way comes next. */ midL: boolean; midR: boolean; ground: number; hidden: boolean };
export type Way = { posts: Post[]; half: number; lanes: number; one: boolean; link: boolean; id: number; tint: number; box: boolean; screen: number };
type Pier = { x: number; y: number; z: number; rx: number; rz: number; from: number; to: number; legs: number[]; tint: number; steel: boolean };
export type Highways = { ways: Way[]; piers: Pier[]; under: (x: number, z: number) => number };

const STEP = 4, LANE = 3.25, G = 12, nets = new WeakMap<City, Highways>();
type Edge = { a: number; b: number; highway: string; oneway: number; lanes: number; bridge: number; tunnel: number; flyover: number; layer: number; pts: number[] };
export function highways(city: City): Highways {
  const had = nets.get(city); if (had) return had;
  const ways: Way[] = [];
  for (const { edges } of city.read("roads.json") as { edges: Edge[] }[]) {
    // Pieces that follow each other are one way, so that its parapets run on.
    const own = edges.filter(e => !e.tunnel && (e.flyover || e.highway.startsWith("motorway"))), ends = new Map<number, Edge[]>(), done = new Set<Edge>(); for (const e of own) for (const n of [e.a, e.b]) { const l = ends.get(n); if (l) l.push(e); else ends.set(n, [e]); }
    const like = (e: Edge, f: Edge) => e !== f && e.oneway === f.oneway && e.lanes === f.lanes && e.highway === f.highway;
    const next = (e: Edge, n: number) => { const l = ends.get(n)!; if (l.length !== 2) return undefined; const f = l[0] === e ? l[1] : l[0]; return like(e, f) && !done.has(f) && (!e.oneway || (e.b === n ? f.a === n : f.b === n)) ? f : undefined; };
    for (const e of own) {
      if (done.has(e)) continue; done.add(e); let pts: V3[] = points(e.pts), a = e.a, b = e.b;
      for (let f = next(e, b), last = e; f; last = f, f = next(last, b)) { done.add(f); const q = points(f.pts); if (f.a !== b) q.reverse(); pts.push(...q.slice(1)); b = f.a === b ? f.b : f.a; }
      for (let f = next(e, a), last = e; f; last = f, f = next(last, a)) { done.add(f); const q = points(f.pts); if (f.b !== a) q.reverse(); pts = [...q.slice(0, -1), ...pts]; a = f.b === a ? f.a : f.b; }
      const link = e.highway.endsWith("_link"), lanes = Math.max(1, Math.min(6, e.lanes || (link ? 1 : 2))), d = new Dice(Math.round(pts[0][0] / 400), Math.round(pts[0][2] / 400)), posts = along(city, pts); if (posts.length < 2) continue;
      ways.push({ posts, half: lanes * LANE / 2 + (link ? 0.95 : 1.05), lanes, one: !!e.oneway, link, id: ways.length, tint: d.pick([0xa7b3aa, 0xb8bdb8, 0x9aa8ae, 0xb3ac9b, 0x93a69c]), box: d.chance(0.45), screen: d.weigh([[4, 0], [2, 1], [2, 2]] as const) });
    }
  }
  // Roads next to each other are one deck. The first of two keeps its width, links come last.
  const order = [...ways].sort((a, b) => Number(a.link) - Number(b.link) || b.lanes - a.lanes || a.id - b.id), rank = new Map(order.map((w, i) => [w, i])), grid = new Map<string, [Way, Post][]>(), key = (x: number, z: number) => `${Math.floor(x / G)},${Math.floor(z / G)}`;
  for (const w of ways) for (const p of w.posts) { p.left = p.right = w.half; const k = key(p.x, p.z), l = grid.get(k); if (l) l.push([w, p]); else grid.set(k, [[w, p]]); }
  const beside = (p: { x: number; z: number; rx: number; rz: number }, reach: number, f: (d: number, along: number, q: Post, w: Way) => void) => { const n = Math.ceil(reach / G); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) for (const [w, q] of grid.get(`${Math.floor(p.x / G) + i},${Math.floor(p.z / G) + j}`) ?? []) { const dx = q.x - p.x, dz = q.z - p.z; f(dx * p.rx + dz * p.rz, dz * p.rx - dx * p.rz, q, w); } };
  for (const w of order) for (const p of w.posts) beside(p, 16, (d, a, q, o) => {
    if (o === w || Math.abs(a) > STEP * 0.75 || Math.abs(q.y - p.y) > 0.9) return; const turn = p.rx * q.rx + p.rz * q.rz; if (Math.abs(turn) < 0.8) return; const gap = Math.abs(d) - w.half - o.half; if (gap > 1.7) return; const against = turn < 0 && w.one && o.one, first = rank.get(w)! < rank.get(o)!;
    // Metres to the seam between the two, on the side where the other lies.
    const to = gap > 0 ? w.half + gap / 2 : first ? w.half : Math.abs(d) - o.half; if (!first && Math.abs(d) < o.half - w.half + 0.4) { p.hidden = true; return; }
    if (d > 0) { p.openR = false; p.midR ||= against; p.right = Math.min(gap > 0 ? Math.max(p.right, to) : p.right, to); } else { p.openL = false; p.midL ||= against; p.left = Math.min(gap > 0 ? Math.max(p.left, to) : p.left, to); }
  });
  // Piers: one for all that runs side by side, about every 34 metres, a little on where the street leaves no room.
  const piers: Pier[] = [], free = (x: number, z: number) => { for (const [i, j] of [[0, 0], [1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]]) { const k = city.kindAt(x + i, z + j); if (k === ROAD || k === RAIL || city.buildingAt(x + i, z + j)) return false; } return true; };
  for (const w of order) for (let i = 4; i < w.posts.length - 2;) {
    const stands = (k: number): boolean => {
      const p = w.posts[k]; if (!p || p.hidden || p.y - p.ground < 4.5) return false; if (piers.some(g => Math.hypot(g.x - p.x, g.z - p.z) < 24 && Math.abs(g.y - p.y) < 2)) return true;
      let from = -p.left, to = p.right, lowest = p.y; for (let pass = 0; pass < 2; pass++) beside(p, 30, (d, a, q, o) => { if (o === w || q.hidden || Math.abs(a) > STEP * 0.6 || Math.abs(q.y - p.y) > 1.2 || Math.abs(p.rx * q.rx + p.rz * q.rz) < 0.85) return; if (d - o.half < to + 2.2 && d + o.half > from - 2.2) { from = Math.min(from, d - o.half); to = Math.max(to, d + o.half); lowest = Math.min(lowest, q.y); } });
      const mid = (from + to) / 2, at = (u: number) => free(p.x + p.rx * u, p.z + p.rz * u), wide = to - from; let legs: number[] | undefined;
      for (let e = 0; e <= wide * 0.22 && !legs; e += 0.5) for (const s of [1, -1]) if (at(mid + s * e)) { legs = [mid + s * e]; break; }
      if (wide > 17 && legs) { const l = [mid - wide * 0.24, mid + wide * 0.24]; if (l.every(at)) legs = l; }
      if (!legs) { let l: number | undefined, r: number | undefined; for (let e = wide * 0.22; e < wide / 2 + 7 && (l === undefined || r === undefined); e += 0.5) { if (l === undefined && at(mid - e)) l = mid - e; if (r === undefined && at(mid + e)) r = mid + e; } if (l !== undefined && r !== undefined) legs = [l, r]; }
      if (!legs) return false; piers.push({ x: p.x, y: lowest, z: p.z, rx: p.rx, rz: p.rz, from, to, legs, tint: w.tint, steel: new Dice(p.x, p.z, 3).chance(0.35) }); return true;
    };
    let step = 0; for (const k of [0, 1, -1, 2, -2, 3, -3]) if (stands(i + k)) { step = 8 + Math.min(0, k); break; } i += step || 5;
  }
  const under = (x: number, z: number) => { let y = Infinity; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const [w, q] of grid.get(`${Math.floor(x / G) + i},${Math.floor(z / G) + j}`) ?? []) if (Math.abs((x - q.x) * q.rx + (z - q.z) * q.rz) < w.half + 0.8 && Math.abs((z - q.z) * q.rx - (x - q.x) * q.rz) < STEP && q.y - q.ground > 3) y = Math.min(y, q.y - DEEP - 0.5); return y; };
  const net = { ways, piers, under }; nets.set(city, net); return net;
}
const points = (p: number[]) => { const o: V3[] = []; for (let i = 0; i < p.length; i += 3) o.push([p[i], p[i + 1], p[i + 2]]); return o; };
/** Posts every four metres along a line, its corners rounded and its climbs made even. */
function along(city: City, line: V3[]): Post[] {
  const at = [0]; for (let i = 1; i < line.length; i++) at.push(at[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][2] - line[i - 1][2])); const L = at[at.length - 1]; if (L < 3) return []; const m = Math.max(1, Math.round(L / STEP)); let p: V3[] = [], k = 0;
  for (let i = 0; i <= m; i++) { const s = L * i / m; while (k + 2 < line.length && at[k + 1] < s) k++; const t = Math.min(1, (s - at[k]) / (at[k + 1] - at[k] || 1)); p.push([0, 1, 2].map(c => line[k][c] + (line[k + 1][c] - line[k][c]) * t) as V3); }
  for (let n = 0; n < 6; n++) p = p.map((v, i) => i && i < m ? [0, 1, 2].map(c => (p[i - 1][c] + 2 * v[c] + p[i + 1][c]) / 4) as V3 : v); for (let n = 0; n < 24; n++) p = p.map((v, i) => i && i < m ? [v[0], (p[i - 1][1] + 2 * v[1] + p[i + 1][1]) / 4, v[2]] : v);
  return p.map((v, i): Post => { const a = p[Math.max(0, i - 1)], b = p[Math.min(m, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return { x: v[0], y: v[1], z: v[2], rx: -(b[2] - a[2]) / l, rz: (b[0] - a[0]) / l, s: L * i / m, left: 0, right: 0, openL: true, openR: true, midL: false, midR: false, ground: city.ground(v[0], v[2]), hidden: false }; });
}

const SURFACE = look(0x57575a, layer.asphalt, 0.92), CONCRETE = look(0xa9a59c, layer.concreteWorn, 0.92), SLAB = look(0x8c8981, layer.concrete, 0.95), CAST = look(0x55524d, layer.paint, 0.95), WHITE = look(0xdedcd4, MARKING, 0.6), RAILING = look(0xa9aeab, layer.metal, 0.45, 0.7), PANEL = look(0xb9bfbd, layer.corrugated, 0.55), GLASSY = look(0x9fb0ae, layer.paint, 0.18), JOINT = look(0x3a3a3c, layer.metal, 0.5, 0.5), PIPE = look(0x9c9b94, layer.paint, 0.6);
/** The parapet from the road outwards: metres out from the edge, and up. */
const PARAPET: [number, number][] = [[0, 0], [0.03, 0.12], [0.08, 0.3], [0.13, 0.92], [0.15, 0.95], [0.33, 0.95], [0.35, 0.93], [0.35, -0.3], [0.33, -0.34], [0.27, -0.34]];
/** Metres from the road to the foot of the girders. */
export const DEEP = 2.35;
const TOP = 0.62;

export function highway(b: Builder, city: City) {
  const net = highways(city), here = (x: number, z: number) => x >= b.ox && x < b.ox + CELL && z >= b.oz && z < b.oz + CELL, at = (p: Post, u: number, v: number): V3 => [p.x + p.rx * u, p.y + v, p.z + p.rz * u];
  for (const w of net.ways) for (let i = 0; i + 1 < w.posts.length; i++) {
    const p = w.posts[i], q = w.posts[i + 1]; if (!here((p.x + q.x) / 2, (p.z + q.z) / 2) || (p.hidden && q.hidden) || p.y < p.ground - 0.4) continue;
    const L = q.s - p.s, quad = (u0: number, v0: number, u1: number, v1: number, m: Look, U0 = u0, U1 = u1, V0 = v0, V1 = v1, cavity?: number) => b.quad(at(p, u0, v0), at(p, u1, v1), at(q, U1, V1), at(q, U0, V0), m, cavity), high = p.y - p.ground > 2.9 && q.y - q.ground > 2.2, dir = Math.atan2(-(p.rz + q.rz), p.rx + q.rx);
    b.quad(at(p, -p.left, 0), at(p, p.right, 0), at(q, q.right, 0), at(q, -q.left, 0), SURFACE);
    // Lines: whole ones along the edges, dashes of eight metres between the lanes.
    const line = (u: number, f0 = 0, f1 = 1) => { if (u < -Math.min(p.left, q.left) + 0.1 || u > Math.min(p.right, q.right) - 0.1) return; const P = (f: number, e: number): V3 => [p.x + (q.x - p.x) * f + (p.rx + (q.rx - p.rx) * f) * e, p.y + (q.y - p.y) * f + 0.007, p.z + (q.z - p.z) * f + (p.rz + (q.rz - p.rz) * f) * e]; b.quad(P(f0, u - 0.075), P(f0, u + 0.075), P(f1, u + 0.075), P(f1, u - 0.075), WHITE); };
    const edge = w.lanes * LANE / 2; line(-edge + 0.05); line(edge - 0.05);
    for (let k = 1; k < w.lanes; k++) { const s0 = p.s % 20, u = -edge + k * LANE; if (!w.one && k * 2 === w.lanes) line(u); else { const a = Math.max(0, -s0) / L, e = Math.min(L, 8 - s0) / L; if (e > a) line(u, a, e); if (s0 + L > 20) line(u, (20 - s0) / L, 1); } }
    // A joint across the deck where one span ends.
    if (i % 9 === 4) { const J = (u: number, e: number): V3 => [p.x + p.rx * u - p.rz * e, p.y + 0.009, p.z + p.rz * u + p.rx * e]; b.quad(J(-p.left, -0.16), J(p.right, -0.16), J(p.right, 0.16), J(-p.left, 0.16), JOINT); }
    for (const s of [-1, 1]) {
      const open = s < 0 ? p.openL && q.openL : p.openR && q.openR, mid = s < 0 ? p.midL : p.midR, e0 = s < 0 ? p.left : p.right, e1 = s < 0 ? q.left : q.right, face = (u0: number, v0: number, u1: number, v1: number, m: Look, V0 = v0, V1 = v1) => { const A = at(p, s * (e0 + u0), v0), B = at(p, s * (e0 + u1), v1), C = at(q, s * (e1 + u1), V1), D = at(q, s * (e1 + u0), V0); if (s > 0) b.quad(A, B, C, D, m); else b.quad(B, A, D, C, m); };
      if (mid && !open && s > 0) { // Between the two directions: a wall of concrete, narrow at its top.
        for (const e of [-1, 1]) { const m = (u0: number, v0: number, u1: number, v1: number) => { const A = at(p, e0 + e * u0, v0), B = at(p, e0 + e * u1, v1), C = at(q, e1 + e * u1, v1), D = at(q, e1 + e * u0, v0); if (e < 0) b.quad(A, B, C, D, CONCRETE); else b.quad(B, A, D, C, CONCRETE); }; m(0.3, 0, 0.27, 0.08); m(0.27, 0.08, 0.13, 0.32); m(0.13, 0.32, 0.08, 0.85); m(0.08, 0.85, 0, 0.87); }
        if (i % 2 === 0) b.slab(at(p, e0, 0.87), p.rx, p.rz, -0.13, 0.13, 0, 0.42, -0.012, 0.012, look(0x3f7a55, layer.paint, 0.6), { bevel: 0.004 }); continue; }
      if (!open) continue;
      for (let k = 0; k + 1 < PARAPET.length; k++) { const [u0, v0] = PARAPET[k], [u1, v1] = PARAPET[k + 1], last = k === 6 && !high; face(u0, v0, u1, last ? Math.min(v1, p.ground - p.y - 0.5) : v1, k > 5 ? { ...CONCRETE, cavity: 30 } : CONCRETE, v0, last ? Math.min(v1, q.ground - q.y - 0.5) : v1); if (last) break; }
      if (i % 3 === 0) { const A = at(p, s * (e0 + 0.35), 0); b.slab(A, -p.rz * s, p.rx * s, -0.012, 0.012, -0.3, 0.93, -0.004, 0.003, CAST, { bevel: 0, skip: "bdlr" }); }
      // On the parapet: a rail, or a screen against the noise.
      const post = (h: number) => b.beam(at(p, s * (e0 + 0.24), 0.93), at(p, s * (e0 + 0.24), 0.95 + h), 0.12, 0.1, RAILING, 0.01);
      if (w.screen === 0 || !high) { post(0.32); b.bar([at(p, s * (e0 + 0.24), 1.27), at(q, s * (e1 + 0.24), 1.27)], 0.05, RAILING, 8); }
      else { const h = w.screen === 1 ? 1.05 : 2.5; post(h); for (const e of [0, 1]) { const u = e ? 0.265 : 0.215, m = w.screen === 1 ? PANEL : h > 2 ? PANEL : GLASSY; if (e) face(u, h + 0.93, u, 0.95, m); else face(u, 0.95, u, h + 0.93, m); } face(0.2, h + 0.93, 0.28, h + 0.93, RAILING); }
      if (i % 9 === (s > 0 ? 2 : 6)) b.put("road.light", ...at(p, s * (e0 + 0.24), 0.9), Math.atan2(-s * p.rx, -s * p.rz), { sy: 0.92 });
      if (!high) continue;
      // The deck reaches out over the outer girder.
      face(0.27, -0.34, -0.95, -TOP, { ...SLAB, cavity: 90 });
    }
    if (!high) continue;
    // Below: the slab between the girders, and the girders: plates on edge with their flanges, or one great box.
    const steel = look(w.tint, layer.paint, 0.6), l0 = p.left - (p.openL ? 0.95 : 0), r0 = p.right - (p.openR ? 0.95 : 0), l1 = q.left - (q.openL ? 0.95 : 0), r1 = q.right - (q.openR ? 0.95 : 0); if (l0 + r0 < 0.6) continue;
    b.quad(at(p, r0, -TOP), at(p, -l0, -TOP), at(q, -l1, -TOP), at(q, r1, -TOP), SLAB, 140);
    const F = (f: number, u0: number, u1: number, v: number): V3 => [p.x + (q.x - p.x) * f + (p.rx + (q.rx - p.rx) * f) * (u0 + (u1 - u0) * f), p.y + (q.y - p.y) * f + v, p.z + (q.z - p.z) * f + (p.rz + (q.rz - p.rz) * f) * (u0 + (u1 - u0) * f)], cross = (f: number, a: number, c: number, v0: number, v1: number, t: number) => b.slab(F(f, 0, 0, 0), p.rx, p.rz, a, c, v0, v1, -t, t, { ...steel, cavity: 90 }, { bevel: 0, skip: "lr" });
    if (w.box && l0 + r0 > 4) {
      const in0 = 0.9, a0 = -l0 + in0, c0 = r0 - in0, a1 = -l1 + in0, c1 = r1 - in0, side = (u0: number, U0: number, k: number) => { const A = F(0, u0, u0, -TOP), B = F(0, u0 - k * 0.35, u0 - k * 0.35, -DEEP), C = F(1, U0 - k * 0.35, U0 - k * 0.35, -DEEP), D = F(1, U0, U0, -TOP); if (k > 0) b.quad(A, B, C, D, steel); else b.quad(B, A, D, C, steel); };
      side(c0, c1, 1); side(a0, a1, -1); b.quad(at(p, c0 - 0.35, -DEEP), at(p, a0 + 0.35, -DEEP), at(q, a1 + 0.35, -DEEP), at(q, c1 - 0.35, -DEEP), steel, 60);
      // Seams of the plates, and the ribs that hold what overhangs.
      if (i % 2 === 0) { for (const [u, k] of [[c0, 1], [a0, -1]] as const) { b.beam(at(p, u, -TOP - 0.02), at(p, u - k * 0.35, -DEEP - 0.012), 0.03, 0.02, { ...steel, cavity: 60 }, 0); const o = k > 0 ? p.right : p.left; if (k > 0 ? p.openR : p.openL) b.beam(at(p, u + k * 0.02, -TOP - 0.55), at(p, k * (o + 0.2), -0.42), 0.1, 0.1, steel, 0.006); } cross(0, a0 + 0.35, c0 - 0.35, -DEEP - 0.02, -DEEP, 0.04); }
    } else {
      const n = Math.max(2, Math.round((l0 + r0) / 2.6) + 1), u = (k: number, l: number, r: number) => -l + 0.12 + (l + r - 0.24) * k / (n - 1);
      for (let k = 0; k < n; k++) { const a = u(k, l0, r0), c = u(k, l1, r1), web = (e: number) => { const A = at(p, a + e * 0.012, -TOP), B = at(p, a + e * 0.012, -DEEP + 0.05), C = at(q, c + e * 0.012, -DEEP + 0.05), D = at(q, c + e * 0.012, -TOP); if (e > 0) b.quad(A, B, C, D, steel, k === n - 1 ? 20 : 110); else b.quad(B, A, D, C, steel, k === 0 ? 20 : 110); }; web(1); web(-1);
        const f = 0.2, flange = (v0: number, v1: number) => { b.quad(at(p, a + f, v0), at(p, a - f, v0), at(q, c - f, v0), at(q, c + f, v0), steel); b.quad(at(p, a - f, v1), at(p, a + f, v1), at(q, c + f, v1), at(q, c - f, v1), steel); b.quad(at(p, a + f, v1), at(p, a + f, v0), at(q, c + f, v0), at(q, c + f, v1), steel); b.quad(at(p, a - f, v0), at(p, a - f, v1), at(q, c - f, v1), at(q, c - f, v0), steel); }; flange(-DEEP, -DEEP + 0.05);
        const outer = k === 0 ? -1 : k === n - 1 ? 1 : 0; if (outer) for (const g of [0.17, 0.5, 0.83]) { const A = F(g, a, c, -DEEP + 0.06), B = F(g, a, c, -TOP); b.slab(A, p.rx * outer, p.rz * outer, 0.012, 0.16, 0, B[1] - A[1], -0.008, 0.008, steel, { bevel: 0, skip: "ltd" }); } }
      if (i % 2 === 0) for (let k = 0; k + 1 < n; k++) { const a = u(k, l0, r0) + 0.02, c = u(k + 1, l0, r0) - 0.02; for (const v of [-TOP - 0.18, -DEEP + 0.25]) b.beam(at(p, a, v), at(p, c, v), 0.09, 0.09, { ...steel, cavity: 110 }, 0); b.beam(at(p, a, -TOP - 0.2), at(p, c, -DEEP + 0.27), 0.07, 0.07, { ...steel, cavity: 110 }, 0); b.beam(at(p, a, -DEEP + 0.27), at(p, c, -TOP - 0.2), 0.07, 0.07, { ...steel, cavity: 110 }, 0); }
    }
    void dir;
  }
  for (const g of net.piers) if (here(g.x, g.z)) pier(b, city, g);
}

/** A beam across under the girders, deep where a column carries it, and the columns. */
function pier(b: Builder, city: City, g: Pier) {
  const at = (u: number, v: number, w = 0): V3 => [g.x + g.rx * u - g.rz * w, g.y + v, g.z + g.rz * u + g.rx * w], m = g.steel ? look(g.tint, layer.paint, 0.6) : CONCRETE, top = -DEEP - 0.28, T = g.steel ? 0.85 : 1.05, C = Math.max(0.75, Math.min(1.35, (g.to - g.from) * 0.075)), from = Math.min(g.from + 0.5, g.legs[0] - C), to = Math.max(g.to - 0.5, g.legs[g.legs.length - 1] + C), single = g.legs.length === 1, deep = Math.min(2.2, 1.1 + (to - from) * 0.05);
  // Depth of the beam along its length: tips are half of what the middle is.
  const cut = single ? [from, g.legs[0] - C, g.legs[0] + C, to] : [from, g.legs[0], g.legs[1], to], low = (k: number) => single ? k === 0 || k === 3 ? deep * 0.5 : deep : (k === 0 && cut[0] < cut[1] - 1) || (k === 3 && cut[3] > cut[2] + 1) ? deep * 0.55 : deep;
  for (let k = 0; k < 3; k++) { const a = cut[k], c = cut[k + 1]; if (c - a < 0.05) continue; const A = top - low(k), D = top - low(k + 1);
    b.quad(at(a, A, T), at(c, D, T), at(c, top, T), at(a, top, T), m); b.quad(at(c, D, -T), at(a, A, -T), at(a, top, -T), at(c, top, -T), m); b.quad(at(a, top, T), at(c, top, T), at(c, top, -T), at(a, top, -T), m); b.quad(at(a, A, -T), at(c, D, -T), at(c, D, T), at(a, A, T), m, 60); }
  b.quad(at(from, top - low(0), -T), at(from, top - low(0), T), at(from, top, T), at(from, top, -T), m); b.quad(at(to, top - low(3), T), at(to, top - low(3), -T), at(to, top, -T), at(to, top, T), m);
  for (const u of g.legs) { const f = at(u, 0), ground = city.ground(f[0], f[2]), h = g.y + top - deep + 0.05 - ground; if (h < 0.5) continue;
    b.slab([f[0], ground - 0.4, f[2]], g.rx, g.rz, -C, C, 0, h + 0.4, -T * 0.92, T * 0.92, m, { bevel: 0.16, skip: "td" });
    b.slab([f[0], ground - 0.3, f[2]], g.rx, g.rz, -C - 0.25, C + 0.25, 0, 0.42, -T * 0.92 - 0.25, T * 0.92 + 0.25, CONCRETE, { bevel: 0.03, skip: "d" });
    // Rain comes down in a pipe; a road beside it has bars of yellow and black on the column.
    const s = u > (g.from + g.to) / 2 ? 1 : -1; b.bar([at(u + s * (C + 0.09), top - 0.3, T * 0.4), [...at(u + s * (C + 0.09), 0, T * 0.4)].map((v, k) => k === 1 ? ground + 0.05 : v) as V3], 0.075, PIPE, 9); for (let v = 1.2; v < h; v += 2.4) { const o = at(u + s * (C + 0.05), 0, T * 0.4); b.slab([o[0], ground + v, o[2]], g.rx, g.rz, -0.09, 0.09, 0, 0.05, -0.1, 0.1, JOINT, { bevel: 0 }); }
    const near = [2.6, -2.6].some(d => { const o = at(u + d * 1.2, 0); return city.kindAt(o[0], o[2]) === ROAD; }) || city.kindAt(f[0], f[2]) === ISLAND;
    if (near) for (const e of [1, -1]) for (let k = 0; k < 6; k++) { const o = at(u, 0, e * (T * 0.92 + 0.004)), a = -C + 0.18 + (2 * C - 0.36) * k / 6, c = -C + 0.18 + (2 * C - 0.36) * (k + 1) / 6; b.slab([o[0], ground + 0.55, o[2]], g.rx * e, g.rz * e, e > 0 ? a : -c, e > 0 ? c : -a, 0, 1.5, 0, 0.006, look(k % 2 ? 0x1c1c1d : 0xe0a81e, layer.paint, 0.5), { bevel: 0, skip: "blrd" }); } }
  // The girders rest on blocks.
  const n = Math.max(2, Math.round((g.to - g.from) / 3)); for (let k = 0; k <= n; k++) { const o = at(g.from + 1.05 + (g.to - g.from - 2.1) * k / n, top); b.slab(o, g.rx, g.rz, -0.28, 0.28, 0, 0.28, -0.28, 0.28, JOINT, { bevel: 0.01, skip: "td" }); }
}

/** The same from half a kilometre and more. */
export function viaducts(b: Builder, city: City, here: (x: number, z: number) => boolean) {
  const net = highways(city), at = (p: Post, u: number, v: number): V3 => [p.x + p.rx * u, p.y + v, p.z + p.rz * u], road = look(0x555557, 61, 0.92), wall = look(0xa9a59c, 61, 0.92), line = look(0x6c6c6c, 61, 0.9); void line;
  for (const w of net.ways) for (let i = 0; i + 1 < w.posts.length; i += 3) {
    const p = w.posts[i], q = w.posts[Math.min(i + 3, w.posts.length - 1)]; if (!here((p.x + q.x) / 2, (p.z + q.z) / 2) || (p.hidden && q.hidden) || p.y < p.ground - 0.4) continue; const steel = look(w.tint, 61, 0.7), high = p.y - p.ground > 2.9;
    b.quad(at(p, -p.left, 0), at(p, p.right, 0), at(q, q.right, 0), at(q, -q.left, 0), road); const low = high ? -0.5 : Math.min(-0.5, p.ground - p.y - 0.5);
    for (const s of [-1, 1]) { if (!(s < 0 ? p.openL : p.openR)) continue; const e0 = s * (s < 0 ? p.left : p.right), e1 = s * (s < 0 ? q.left : q.right), side = (u0: number, v0: number, u1: number, v1: number, m: Look) => { const A = at(p, e0 + s * u0, v0), B = at(p, e0 + s * u1, v1), C = at(q, e1 + s * u1, v1), D = at(q, e1 + s * u0, v0); if (s > 0) b.quad(A, B, C, D, m); else b.quad(B, A, D, C, m); }; const h = w.screen && high ? w.screen === 1 ? 2 : 3.4 : 1; side(0, 0, 0.1, h, wall); side(0.1, h, 0.35, h, wall); side(0.35, h, 0.35, low, wall); if (high) { side(0.35, low, -0.9, -TOP, wall); side(-0.9, -TOP, -0.95, -DEEP, steel); } }
    if (high) b.quad(at(p, p.right - 0.95, -DEEP), at(p, -p.left + 0.95, -DEEP), at(q, -q.left + 0.95, -DEEP), at(q, q.right - 0.95, -DEEP), steel);
  }
  for (const g of net.piers) if (here(g.x, g.z)) { const m = g.steel ? look(g.tint, 61, 0.7) : wall; b.slab([g.x, g.y - DEEP - 1.8, g.z], g.rx, g.rz, Math.min(g.from, g.legs[0] - 1), Math.max(g.to, g.legs[g.legs.length - 1] + 1), 0, 1.6, -1, 1, m, { bevel: 0 }); for (const u of g.legs) { const x = g.x + g.rx * u, z = g.z + g.rz * u, y = city.ground(x, z); b.slab([x, y - 0.5, z], g.rx, g.rz, -1.1, 1.1, 0, g.y - DEEP - 1.7 - y + 0.5, -1, 1, m, { bevel: 0, skip: "td" }); } }
}
