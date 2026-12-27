// Railways: track on ballast, on embankments between walls or on girders over the streets, with its wires; platforms
// under their roofs; footbridges.
import { rail as path } from "@threert/sculpt";
import type { Place } from "./craft.ts";
import { layer, TINTED } from "../layers.ts";
import { look, type Builder, type Look, type V3 } from "./build.ts";
import { CELL, Dice, ROAD, type City, type Rail } from "./data.ts";
import { LOW, cast, footings, overhead, spans, type Span } from "./railbridge.ts";

/** A place on a track: the top of its rails, the way to its right, and what is beside it. */
type Post = { x: number; y: number; z: number; rx: number; rz: number; s: number; /** Metres to the edge on either side; an edge is `open` where no track comes next. */ left: number; right: number; /** How much higher the ballast is there. */ riseL: number; riseR: number; openL: boolean; openR: boolean; ground: number; over: boolean };
type Track = { posts: Post[]; bridge: boolean; id: number; name: string; /** Where it crosses streets. */ spans: Span[] };
type Gantry = { x: number; y: number; z: number; rx: number; rz: number; from: number; to: number; tracks: number[] };
type Net = { tracks: Track[]; gantries: Gantry[]; platforms: { y: number; ring: [number, number][] }[]; canopies: { y: number; ring: [number, number][] }[]; bridges: { pts: V3[]; width: number; steps: boolean }[] };

const STEP = 3, nets = new WeakMap<City, Net>();
export function railways(city: City): Net {
  const had = nets.get(city); if (had) return had;
  const lines = city.read("rails.json").flat() as Rail[], all = city.read("structures.json"), built = { platforms: all.flatMap(b => b.platforms ?? []), canopies: all.flatMap(b => b.canopies ?? []), footbridges: all.flatMap(b => b.footbridges ?? []) };
  const tracks = lines.map((r, id): Track => {
    const n = r.pts.length / 3, at: number[] = [0]; for (let i = 1; i < n; i++) at.push(at[i - 1] + Math.hypot(r.pts[i * 3] - r.pts[i * 3 - 3], r.pts[i * 3 + 2] - r.pts[i * 3 - 1]));
    const L = at[n - 1], m = Math.max(1, Math.round(L / STEP)), posts: Post[] = []; let k = 0;
    for (let i = 0; i <= m; i++) { const s = L * i / m; while (k + 2 < n && at[k + 1] < s) k++; const t = Math.min(1, (s - at[k]) / (at[k + 1] - at[k] || 1)), g = (c: number) => r.pts[k * 3 + c] + (r.pts[k * 3 + 3 + c] - r.pts[k * 3 + c]) * t; posts.push({ x: g(0), y: g(1), z: g(2), rx: 0, rz: 0, s, left: 2.75, right: 2.75, riseL: 0, riseR: 0, openL: true, openR: true, ground: 0, over: false }); }
    posts.forEach((p, i) => { const a = posts[Math.max(0, i - 1)], b = posts[Math.min(m, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; p.rx = -(b.z - a.z) / l; p.rz = (b.x - a.x) / l; p.ground = city.ground(p.x, p.z); p.over = city.kindAt(p.x, p.z) === ROAD; });
    return { posts, bridge: !!r.bridge, id, name: r.name ?? "", spans: [] };
  });
  // Who runs beside whom.
  const grid = new Map<string, [number, number][]>(), G = 8; tracks.forEach((t, i) => t.posts.forEach((p, k) => { const c = `${Math.floor(p.x / G)},${Math.floor(p.z / G)}`, l = grid.get(c); if (l) l.push([i, k]); else grid.set(c, [[i, k]]); }));
  const beside = (p: Post, reach: number, f: (d: number, along: number, q: Post, track: number) => void) => { const n = Math.ceil(reach / G); for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) for (const [t, k] of grid.get(`${Math.floor(p.x / G) + i},${Math.floor(p.z / G) + j}`) ?? []) { const q = tracks[t].posts[k], dx = q.x - p.x, dz = q.z - p.z; f(dx * p.rx + dz * p.rz, dz * p.rx - dx * p.rz, q, t); } };
  // They share one bed if a track comes next within ten metres and not much higher or lower.
  tracks.forEach((t, i) => { for (const p of t.posts) beside(p, 10, (d, a, q, o) => { const w = Math.abs(d) / 2, h = q.y - p.y; if (o === i || Math.abs(a) > STEP * 0.8 || w < 0.2 || w > 4.9 || Math.abs(h) > Math.min(1.7, 0.25 + w * 0.6)) return; if (d > 0 && (p.openR || w < p.right)) { p.right = Math.max(1.3, w); p.openR = false; p.riseR = w > 1.3 ? h / 2 : 0; } if (d < 0 && (p.openL || w < p.left)) { p.left = Math.max(1.3, w); p.openL = false; p.riseL = w > 1.3 ? h / 2 : 0; } }); });
  for (const t of tracks) t.spans = spans(city, t.posts, t.bridge, t.name);
  // Portals over all tracks that run side by side, every 45 metres or so.
  const gantries: Gantry[] = [];
  for (const t of tracks) for (let i = 7; i < t.posts.length - 3; i += 15) {
    const p = t.posts[i]; if (gantries.some(g => Math.hypot(g.x - p.x, g.z - p.z) < 32 && Math.abs(g.y - p.y) < 2)) continue;
    const near: [number, number][] = [[0, t.id]]; beside(p, 34, (d, a, q, o) => { if (Math.abs(a) < STEP * 0.6 && Math.abs(q.y - p.y) < 1.1 && !near.some(n => Math.abs(n[0] - d) < 1.5)) near.push([d, o]); });
    near.sort((a, b) => a[0] - b[0]); let a = near.findIndex(n => n[0] === 0), b = a; while (a > 0 && near[a][0] - near[a - 1][0] < 9) a--; while (b + 1 < near.length && near[b + 1][0] - near[b][0] < 9) b++;
    const mid = (near[a][0] + near[b][0]) / 2; gantries.push({ x: p.x + p.rx * mid, y: p.y, z: p.z + p.rz * mid, rx: p.rx, rz: p.rz, from: near[a][0] - mid - 2.45, to: near[b][0] - mid + 2.45, tracks: near.slice(a, b + 1).map(n => n[0] - mid) });
  }
  const net: Net = { tracks, gantries, platforms: built?.platforms ?? [], canopies: built?.canopies ?? [], bridges: (built?.footbridges ?? []).map((f: any) => { const pts: V3[] = []; for (let i = 0; i < f.pts.length; i += 3) pts.push([f.pts[i], f.pts[i + 1], f.pts[i + 2]]); return { pts, width: f.width, steps: f.steps }; }) };
  nets.set(city, net); return net;
}

/** How high there is room below the railways' bridges; endless where there is none. */
export function headroom(city: City): (x: number, z: number) => number {
  const grid = new Map<string, { p: Post; q: Post }[]>(), G = 8; for (const t of railways(city).tracks) for (const s of t.spans) for (let i = s.from; i < s.to; i++) { const p = t.posts[i], q = t.posts[i + 1], k = `${Math.floor((p.x + q.x) / 2 / G)},${Math.floor((p.z + q.z) / 2 / G)}`, l = grid.get(k); if (l) l.push({ p, q }); else grid.set(k, [{ p, q }]); }
  return (x, z) => { let y = Infinity; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const { p, q } of grid.get(`${Math.floor(x / G) + i},${Math.floor(z / G) + j}`) ?? []) { const dx = x - p.x, dz = z - p.z, a = dz * p.rx - dx * p.rz, u = dx * p.rx + dz * p.rz, L = q.s - p.s; if (a > -0.6 && a < L + 0.6 && u > -Math.max(2.3, p.left) - 0.7 && u < Math.max(2.3, p.right) + 0.7) y = Math.min(y, p.y + LOW); } return y; };
}

const BALLAST = look(0x665f57, layer.gravel, 0.95), RUSTY = look(0x5d4e42, layer.gravel, 0.95), CONCRETE = look(0xa19d94, layer.concreteWorn, 0.92), TROUGH = look(0xb2afa6, layer.concrete, 0.9), STEEL = look(0x5b4a3f, layer.metal, 0.55, 0.45), HEAD = look(0xb9bcbd, layer.metal, 0.22, 1), WIRE = look(0x2b2622, layer.paint, 0.5), GALV = look(0x9ba09f, layer.metal, 0.5, 0.7), FENCE = look(0x8d9391, layer.metal, 0.5, 0.6);
const GIRDERS = [0x7fa39a, 0x8aa0b0, 0x9aa79c, 0xb5a98c, 0x6d8f86];
/** Half the section of a rail of 50 kg: across and up from its top, in metres. Its head is ground bright. */
const RAIL: [number, number][] = [[0, 0], [0.024, -0.001], [0.0325, -0.009], [0.0325, -0.034], [0.008, -0.046], [0.0075, -0.12], [0.0635, -0.142], [0.0635, -0.153]], GAUGE = 1.067 / 2 + 0.0325;

export function rails(b: Builder, city: City) {
  const net = railways(city), here = (x: number, z: number) => x >= b.ox && x < b.ox + CELL && z >= b.oz && z < b.oz + CELL, at = (p: Post, u: number, v: number): V3 => [p.x + p.rx * u, p.y + v, p.z + p.rz * u];
  for (const t of net.tracks) {
    const P = t.posts, tint = GIRDERS[new Dice(Math.round(P[0].x / 60), Math.round(P[0].z / 60)).int(GIRDERS.length)], girder = look(tint, layer.paint, 0.55);
    for (const o of t.spans) footings(b, city, P, o, here);
    for (let i = 0; i + 1 < P.length; i++) {
      const p = P[i], q = P[i + 1]; if (!here((p.x + q.x) / 2, (p.z + q.z) / 2)) continue; const span = t.spans.find(o => i >= o.from && i < o.to);
      const d = new Dice(p.x, p.z, t.id), quad = (u0: number, v0: number, u1: number, v1: number, m: Look, U0 = u0, U1 = u1) => b.quad(at(p, u0, v0), at(p, u1, v1), at(q, U1, v1), at(q, U0, v0), m), dir = Math.atan2(-(p.rz + q.rz), p.rx + q.rx), L = q.s - p.s;
      // The rails, and what holds them.
      for (const s of [-1, 1]) for (const e of [-1, 1]) for (let k = 0; k + 1 < RAIL.length; k++) { const [a, v] = RAIL[k], [c, w] = RAIL[k + 1], u0 = s * GAUGE + e * a, u1 = s * GAUGE + e * c, m = k < 2 ? HEAD : STEEL; if (e > 0) quad(u0, v, u1, w, m); else b.quad(at(p, u1, w), at(p, u0, v), at(q, u0, v), at(q, u1, w), m); }
      const n = Math.max(1, Math.round(L / 0.6)); for (let k = 0; k < n; k++) { const f = (k + 0.5) / n; b.put("rail.sleeper", p.x + (q.x - p.x) * f, p.y + (q.y - p.y) * f - 0.153, p.z + (q.z - p.z) * f, dir, { tint: d.pick([0x98928a, 0x8a8278, 0xa39d92]) }); }
      // Stones, heaped: rows across that sink from the shoulder; between the sleepers a little lower.
      const LAP = 0.3, L0 = p.openL ? 1.95 : p.left + LAP, R0 = p.openR ? 1.95 : p.right + LAP, L1 = q.openL ? 1.95 : q.left + LAP, R1 = q.openR ? 1.95 : q.right + LAP, row = [-1, -0.8, -0.62, -0.42, -0.2, 0, 0.2, 0.42, 0.62, 0.8, 1], m = Math.max(1, Math.round(L / 0.5));
      const bed = (o: Post, u: number): number => { const a = Math.abs(u), side = u < 0 ? o.left : o.right, open = u < 0 ? o.openL : o.openR, r = 0.02 * Math.sin(o.x * 91.7 + u * 57.3 + o.z * 71.1) + 0.013 * Math.sin(u * 131 + o.x * 37); const f = Math.min(1.15, Math.max(0, a - 1.12) / Math.max(0.12, side - 1.12)); return o.y - 0.2 - 0.03 * Math.min(1, Math.max(0, (1.3 - a) / 0.25)) + r * (a < 1.2 ? 0.55 : 1) - (open ? Math.max(0, a - 1.12) * 0.42 : 0.2 * Math.min(1, f) - f * (u < 0 ? o.riseL : o.riseR)); };
      for (let k = 0; k < m; k++) { const lerp = (f: number): Post => ({ ...p, x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, z: p.z + (q.z - p.z) * f, rx: p.rx + (q.rx - p.rx) * f, rz: p.rz + (q.rz - p.rz) * f, riseL: p.riseL + (q.riseL - p.riseL) * f, riseR: p.riseR + (q.riseR - p.riseR) * f, left: p.left + (q.left - p.left) * f, right: p.right + (q.right - p.right) * f }), o0 = lerp(k / m), o1 = lerp((k + 1) / m), w = (f: number, r: number) => r < 0 ? r * (L0 + (L1 - L0) * f) : r * (R0 + (R1 - R0) * f);
        for (let j = 0; j + 1 < row.length; j++) { const c = (o: Post, f: number, r: number): V3 => { const u = w(f, r); return [o.x + o.rx * u, bed(o, u), o.z + o.rz * u]; }; b.quad(c(o0, k / m, row[j]), c(o0, k / m, row[j + 1]), c(o1, (k + 1) / m, row[j + 1]), c(o1, (k + 1) / m, row[j]), j > 1 && j < 8 ? RUSTY : BALLAST, j === 4 || j === 5 ? 60 : 0); } }
      if (span) overhead(b, city, P, i, span);
      const bridge = t.bridge || p.over, deep = bridge ? -1.55 : 0;
      for (const s of [-1, 1]) {
        if (!(s < 0 ? p.openL : p.openR)) continue; const o0 = s < 0 ? p.left : p.right, o1 = s < 0 ? q.left : q.right, face = (u0: number, v0: number, u1: number, v1: number, k: Look, U0 = u0, U1 = u1, V0 = v0, V1 = v1) => { const A = at(p, s * u0, v0), B = at(p, s * u1, v1), C = at(q, s * U1, V1), D = at(q, s * U0, V0); if (s > 0) b.quad(A, B, C, D, k); else b.quad(B, A, D, C, k); };
        const e0 = Math.max(2.3, o0), e1 = Math.max(2.3, o1), low0 = bridge ? deep : p.ground - p.y - 0.6, low1 = bridge ? deep : q.ground - q.y - 0.6;
        // A trough for cables with its lids, the path beside it, and the edge.
        face(1.95, -0.62, 1.95, -0.34, TROUGH); face(1.95, -0.34, 2.28, -0.34, TROUGH); face(2.28, -0.34, 2.28, -0.5, TROUGH); face(2.28, -0.5, e0, -0.5, CONCRETE, 2.28, e1);
        for (let k = 0; k < L / 0.5 - 0.3; k++) { const f = (k + 0.5) * 0.5 / L; b.put("rail.lid", p.x + (q.x - p.x) * f + p.rx * s * 2.115, p.y + (q.y - p.y) * f - 0.34, p.z + (q.z - p.z) * f + p.rz * s * 2.115, dir + Math.PI / 2, { tint: d.pick([0xaaa69c, 0x9c988e, 0xa29d92]) }); }
        if (span) continue; const wall = bridge ? girder : CONCRETE, top = bridge ? 0.42 : -0.28;
        face(e0, -0.5, e0, top, wall, e1, e1); face(e0, top, e0 + 0.2, top, { ...wall, edge: 120 }, e1, e1 + 0.2); if (!bridge && Math.max(p.y - p.ground, q.y - q.ground) > 0.9) {
          const mix = (a: number, c: number, u: number) => a + (c - a) * u / L, foot = (u: number) => mix(p.ground, q.ground, u), P: Place = (u, v, w) => { const o = s * (mix(e0, e1, u) + 0.2 + w); return [mix(p.x + p.rx * o, q.x + q.rx * o, u), v, mix(p.z + p.rz * o, q.z + q.rz * o, u)]; };
          cast(b, P, L, foot, u => mix(p.y, q.y, u) + top, p.s, t.id * 7 + s, s < 0); if (Math.min(p.y - p.ground, q.y - q.ground) > 1.6) for (let k = Math.ceil(p.s / 3); k * 3 < p.s + L; k++) { const u = k * 3 - p.s; b.put("rail.drain", ...P(u, foot(u) + 0.55, 0), Math.atan2(p.rx * s, p.rz * s), {}); }
        } else face(e0 + 0.2, top, e0 + 0.2, low0, wall, e1 + 0.2, e1 + 0.2, top, low1);
        if (bridge) {
          // A plate girder: flanges, and a stiffener every metre and a half.
          const y0 = deep, w = e0 + 0.2; for (const v of [top, y0 + 0.05]) face(w, v, w + 0.14, v, girder, e1 + 0.2, e1 + 0.34), face(w + 0.14, v, w + 0.14, v - 0.045, girder, e1 + 0.34, e1 + 0.34), face(w + 0.14, v - 0.045, w, v - 0.045, girder, e1 + 0.34, e1 + 0.2);
          for (const f of [0.25, 0.75]) { const o = { ...p, x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, z: p.z + (q.z - p.z) * f }, A = at(o, s * w, y0 + 0.06), B = at(o, s * w, top - 0.05); b.slab([A[0], A[1], A[2]], -p.rz * s, p.rx * s, -0.008, 0.008, 0, B[1] - A[1], -0.12, 0, girder, { bevel: 0, skip: "bd" }); }
          b.bar([at(p, s * (w - 0.1), top + 0.75), at(q, s * (e1 + 0.1), top + 0.75)], 0.02, FENCE); b.bar([at(p, s * (w - 0.1), top + 0.4), at(q, s * (e1 + 0.1), top + 0.4)], 0.016, FENCE); b.beam(at(p, s * (w - 0.1), top - 0.02), at(p, s * (w - 0.1), top + 0.77), 0.05, 0.05, FENCE, 0.005);
        } else {
          // A fence along its top.
          b.put("rail.fence", (p.x + q.x) / 2 + p.rx * s * (e0 + e1 + 0.2) / 2, (p.y + q.y) / 2 + top, (p.z + q.z) / 2 + p.rz * s * (e0 + e1 + 0.2) / 2, dir + Math.PI / 2, { sx: L / 3 });
        }
      }
      if (bridge && !span) { const l0 = p.openL ? Math.max(2.3, p.left) + 0.2 : p.left, r0 = p.openR ? Math.max(2.3, p.right) + 0.2 : p.right, l1 = q.openL ? Math.max(2.3, q.left) + 0.2 : q.left, r1 = q.openR ? Math.max(2.3, q.right) + 0.2 : q.right; b.quad(at(p, r0, deep), at(p, -l0, deep), at(q, -l1, deep), at(q, r1, deep), look(0x6e6a63, layer.concrete, 0.95), 120);
        // Piers where no road is below.
        if (i % 5 === 2 && p.y - p.ground > 3.4 && !p.over) { const C = at(p, 0, deep - 0.7), w = Math.min(l0, 1.9), e = Math.min(r0, 1.9); b.slab([p.x, p.ground, p.z], p.rx, p.rz, -w * 0.6, e * 0.6, -0.5, C[1] - p.ground, -0.55, 0.55, CONCRETE, { bevel: 0.12, skip: "td" }); b.slab([p.x, C[1], p.z], p.rx, p.rz, -l0, r0, 0, 0.7, -0.7, 0.7, CONCRETE, { bevel: 0.05, skip: "t" }); } }
      // Contact wire and the one that carries it, droppers between.
      const h = (o: Post, a: number) => at(o, a, 5.05), sag = (s: number) => 0.85 - 0.45 * Math.sin(((s / 45) % 1) * Math.PI), z = (s: number) => 0.2 * Math.cos(s / 45 * Math.PI);
      b.wire([h(p, z(p.s)), h(q, z(q.s))], 0.0085, WIRE, 3); const up = (v: V3, e: number): V3 => [v[0], v[1] + e, v[2]]; b.wire([up(h(p, z(p.s)), sag(p.s)), up(h(q, z(q.s)), sag(q.s))], 0.008, WIRE, 3); b.wire([h(p, z(p.s)), up(h(p, z(p.s)), sag(p.s))], 0.004, WIRE, 3);
    }
  }
  for (const g of net.gantries) if (here(g.x, g.z)) portal(b, city, g);
  for (const p of net.platforms) platform(b, city, p, here); for (const c of net.canopies) canopy(b, city, c, net, here); for (const f of net.bridges) footbridge(b, city, f, here);
}

/** Two steel posts, a lattice beam across the tracks, and for each an arm and its insulators. */
function portal(b: Builder, city: City, g: Gantry) {
  const at = (u: number, v: number, w = 0): V3 => [g.x + g.rx * u - g.rz * w, g.y + v, g.z + g.rz * u + g.rx * w], T = 6.35, B = 5.85, posts = [g.from, g.to];
  for (const u of posts) { const foot = at(u, 0), low = Math.min(city.ground(foot[0], foot[2]), g.y - 0.5) - g.y, up = low < -2.6, y = up ? -1.1 : low; b.bar([at(u, y), at(u, 6.9)], 0.11, GALV, 10);
    // High up it stands on an arm at the side of the bridge or viaduct.
    if (up) { const s = Math.sign(u); for (const v of [-0.62, -1.05]) b.beam(at(u + s * 0.16, v), at(u - s * 1.1, v), 0.16, 0.1, GALV, 0.008); continue; } b.slab([foot[0], g.y - 0.62, foot[2]], g.rx, g.rz, -0.3, 0.3, 0, 0.3, -0.3, 0.3, CONCRETE, { bevel: 0.02, skip: "d" }); }
  const n = Math.max(2, Math.round((g.to - g.from) / 0.9)); for (const w of [-0.16, 0.16]) { for (const v of [B, T]) b.beam(at(g.from, v, w), at(g.to, v, w), 0.065, 0.065, GALV, 0.006); for (let i = 0; i < n; i++) { const a = g.from + (g.to - g.from) * i / n, c = g.from + (g.to - g.from) * (i + 1) / n; b.beam(at(a, i % 2 ? T : B, w), at(c, i % 2 ? B : T, w), 0.04, 0.012, GALV, 0); } }
  for (const u of g.tracks) { b.bar([at(u, B), at(u, 5.55)], 0.03, GALV); b.put("rail.insulator", ...at(u, 5.55), Math.atan2(-g.rz, g.rx)); b.bar([at(u - 0.75, 5.32), at(u + 0.3, 5.1)], 0.017, GALV); b.bar([at(u - 0.75, B), at(u - 0.75, 5.3)], 0.022, GALV); }
}

const inside = (x: number, z: number, r: [number, number][]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > z !== r[j][1] > z && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
/** The part of an outline within the cell. */
function clip(ring: [number, number][], b: Builder): [number, number][] {
  let p = ring; for (const [axis, lim, sign] of [[0, b.ox, 1], [0, b.ox + CELL, -1], [1, b.oz, 1], [1, b.oz + CELL, -1]] as const) { const out: [number, number][] = []; for (let i = 0; i < p.length; i++) { const a = p[i], c = p[(i + 1) % p.length], ia = (a[axis] - lim) * sign >= 0, ic = (c[axis] - lim) * sign >= 0; if (ia) out.push(a); if (ia !== ic) { const t = (lim - a[axis]) / (c[axis] - a[axis]); out.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]); } } p = out; if (p.length < 3) return []; } return p;
}
const area = (r: [number, number][]) => { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], c = r[(i + 1) % r.length]; s += a[0] * c[1] - c[0] * a[1]; } return s / 2; };
/** Outlines run so that their right side is inside. */
const ordered = (r: [number, number][]) => { const o = r.filter((p, i) => { const q = r[(i + 1) % r.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05; }); return area(o) > 0 ? o : o.reverse(); };
/** Each side of an outline in pieces of a few metres that lie in the cell: ends, the way along, and the way in. */
function* sides(ring: [number, number][], here: (x: number, z: number) => boolean, step = 2) {
  for (let i = 0; i < ring.length; i++) { const a = ring[i], c = ring[(i + 1) % ring.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(1, Math.round(L / step)), tx = (c[0] - a[0]) / L, tz = (c[1] - a[1]) / L; for (let k = 0; k < n; k++) { const x = a[0] + tx * L * (k + 0.5) / n, z = a[1] + tz * L * (k + 0.5) / n; if (here(x, z)) yield { x, z, tx, tz, nx: -tz, nz: tx, L: L / n, k, long: L }; } }
}
const FLOOR = look(0x9b9790, layer.paverSlab, 0.9), EDGE = look(0xc4c1b8, layer.concrete, 0.85), ROOF = look(0xaeb4b2, layer.corrugated, 0.6), PAINT = look(0xd3d6d2, layer.paint, 0.5);
function platform(b: Builder, city: City, p: { y: number; ring: [number, number][] }, here: (x: number, z: number) => boolean) {
  const ring = ordered(p.ring), part = clip(ring, b); if (part.length < 3) return; const y = p.y; b.sheet([Float32Array.from(part.flatMap(([x, z]) => [x, y, z]))], FLOOR);
  for (const s of sides(ring, here)) {
    const o: V3 = [s.x, y, s.z], low = Math.max(-1.45, city.ground(s.x, s.z) - y - 0.3), h = s.L / 2; b.slab(o, s.tx, s.tz, -h, h, -0.16, 0.012, -0.05, 0.42, EDGE, { bevel: 0.012, skip: "blr" }); b.slab(o, s.tx, s.tz, -h, h, low, -0.16, 0.06, 0.3, CONCRETE, { bevel: 0, skip: "ftlrd" });
    if (s.long > 6) for (let k = 0; k < Math.round(s.L / 0.3); k++) { const u = -h + (k + 0.5) * s.L / Math.round(s.L / 0.3), w = 0.98; if (inside(s.x + s.tx * u + s.nx * (w + 0.4), s.z + s.tz * u + s.nz * (w + 0.4), ring)) b.put("road.dots", s.x + s.tx * u + s.nx * w, y + 0.002, s.z + s.tz * u + s.nz * w, Math.atan2(-s.tz, s.tx), {}); }
  }
  // What stands on it, in rows down its middle.
  const d = new Dice(ring[0][0], ring[0][1]), longest = ring.map((a, i) => { const c = ring[(i + 1) % ring.length]; return { a, c, L: Math.hypot(c[0] - a[0], c[1] - a[1]) }; }).sort((a, c) => c.L - a.L)[0], tx = (longest.c[0] - longest.a[0]) / longest.L, tz = (longest.c[1] - longest.a[1]) / longest.L;
  for (const s of sides(ring, here, 7)) { if (s.long < 9) continue; let w = 1; while (w < 9 && inside(s.x + s.nx * (w * 2), s.z + s.nz * (w * 2), ring)) w += 0.25; if (w < 1.8 || w > 8.5) continue; const x = s.x + s.nx * w, z = s.z + s.nz * w, turn = Math.atan2(-s.tz, s.tx), kind = d.weigh([[3, "prop.bench"], [2, "prop.vending"], [3, ""]] as const); if (kind && d.chance(0.5)) b.put(kind, x, y, z, turn, kind === "prop.vending" ? { tint: d.pick([0xe8e8e4, 0xc4161c, 0x1c4f9c]) } : {}); }
  void tx; void tz;
}
function canopy(b: Builder, city: City, c: { y: number; ring: [number, number][] }, net: Net, here: (x: number, z: number) => boolean) {
  const ring = ordered(c.ring), part = clip(ring, b); if (part.length < 3) return; const y = c.y; b.sheet([Float32Array.from(part.flatMap(([x, z]) => [x, y, z]))], ROOF);
  // Its underside: the same sheet, turned.
  const from = b.idx.length; b.sheet([Float32Array.from(part.flatMap(([x, z]) => [x, y - 0.24, z]))], { ...PAINT, cavity: 60 }); for (let i = from; i < b.idx.length; i += 3) { const t = b.idx[i + 1]; b.idx[i + 1] = b.idx[i + 2]; b.idx[i + 2] = t; } for (let i = new Set(b.idx.slice(from)).size, k = b.nor.length / 3 - 1; i > 0; i--, k--) b.nor[k * 3 + 1] = -1;
  for (const s of sides(ring, here, 3)) { b.slab([s.x, y, s.z], s.tx, s.tz, -s.L / 2, s.L / 2, -0.26, 0.05, -0.05, 0.08, PAINT, { bevel: 0.02, skip: "lr" }); }
  // Posts of steel where a platform is below, a beam from each to the edges, lamps along it.
  const deck = net.platforms.filter(p => p.y < y - 1.8 && p.y > y - 9); if (!deck.length) { for (const s of sides(ring, here, 8)) { const x = s.x + s.nx * 0.5, z = s.z + s.nz * 0.5, g = city.ground(x, z); if (y - g < 9 && y - g > 2 && !city.buildingAt(x, z) && city.kindAt(x, z) !== ROAD && s.k % 2 === 0) b.bar([[x, g - 0.1, z], [x, y - 0.2, z]], 0.07, PAINT, 10); } return; }
  for (const s of sides(ring, here, 6)) { if (s.long < 12) continue; let w = 1; while (w < 12 && inside(s.x + s.nx * w, s.z + s.nz * w, ring)) w += 0.25; const m = w / 2, x = s.x + s.nx * m, z = s.z + s.nz * m, on = deck.find(p => inside(x, z, p.ring)); if (!on || s.nx + s.nz * 0.01 < 0) continue; b.beam([x, on.y - 0.05, z], [x, y - 0.24, z], 0.2, 0.2, PAINT, 0.012); b.beam([x - s.nx * (m - 0.1), y - 0.34, z - s.nz * (m - 0.1)], [x + s.nx * (m - 0.1), y - 0.34, z + s.nz * (m - 0.1)], 0.12, 0.2, PAINT, 0.01); const turn = Math.atan2(-s.tz, s.tx); for (const e of [-1, 1]) b.put("in.panel", x + s.nx * m * 0.5 * e + s.tx * 1.5, y - 0.25, z + s.nz * m * 0.5 * e + s.tz * 1.5, turn); }
}
function footbridge(b: Builder, city: City, f: { pts: V3[]; width: number; steps: boolean }, here: (x: number, z: number) => boolean) {
  const P = f.pts, w = f.width / 2, rail2 = look(0xb7bbb8, layer.paint, 0.5), side = P.map((p, i) => { const a = P[Math.max(0, i - 1)], c = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(c[0] - a[0], c[2] - a[2]) || 1; return [-(c[2] - a[2]) / l, (c[0] - a[0]) / l]; }); let run = 0;
  for (let i = 0; i + 1 < P.length; i++) {
    const p = P[i], q = P[i + 1], L = Math.hypot(q[0] - p[0], q[2] - p[2]); run += L; if (!here((p[0] + q[0]) / 2, (p[2] + q[2]) / 2) || L < 0.05) continue; const g = city.ground((p[0] + q[0]) / 2, (p[2] + q[2]) / 2), up = (p[1] + q[1]) / 2 - g; if (up < 1.2 && Math.abs(q[1] - p[1]) < 0.4) continue;
    if (city.buildingAt((p[0] + q[0]) / 2, (p[2] + q[2]) / 2) && city.topAt((p[0] + q[0]) / 2, (p[2] + q[2]) / 2) > (p[1] + q[1]) / 2) continue;
    const at = (k: number, u: number, v: number): V3 => [P[k][0] + side[k][0] * u, P[k][1] + v, P[k][2] + side[k][1] * u], tx = (q[0] - p[0]) / L, tz = (q[2] - p[2]) / L, climbs = Math.abs(q[1] - p[1]) / L > 0.2;
    if (climbs) { const n = Math.max(1, Math.round(Math.abs(q[1] - p[1]) / 0.16)), rise = (q[1] - p[1]) / n; for (let k = 0; k < n; k++) { const y = p[1] + (rise > 0 ? k + 1 : k) * rise; b.slab([p[0], y, p[2]], tx, tz, L * k / n - (rise > 0 ? 0.02 : 0), L * (k + 1) / n + (rise < 0 ? 0.02 : 0), -0.2, 0, -w, w, look(0x8f9290, layer.concrete, 0.85), { bevel: 0.008 }); } }
    else b.quad(at(i, w, 0), at(i, -w, 0), at(i + 1, -w, 0), at(i + 1, w, 0), look(0x8b8780, layer.paverBlock, 0.9));
    b.quad(at(i, -w, -0.42), at(i, w, -0.42), at(i + 1, w, -0.42), at(i + 1, -w, -0.42), CONCRETE, 110);
    for (const s of [-1, 1]) { const e = w * s, quad = (u0: number, v0: number, u1: number, v1: number, m: Look) => { const a = at(i, u0, v0), c = at(i, u1, v1), d = at(i + 1, u1, v1), h = at(i + 1, u0, v0); if (s > 0) b.quad(a, c, d, h, m); else b.quad(c, a, h, d, m); }; quad(e, 0.14, e + 0.12 * s, 0.14, EDGE); quad(e + 0.12 * s, 0.14, e + 0.12 * s, -0.42, EDGE); quad(e, 0, e, 0.14, EDGE);
      const o = e + 0.05 * s; b.beam(at(i, o, 1.12), at(i + 1, o, 1.12), 0.06, 0.05, rail2, 0.015); b.beam(at(i, o, 0.24), at(i + 1, o, 0.24), 0.03, 0.03, rail2, 0.006); const n = Math.max(1, Math.round(L / 0.12)); for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, A = at(i, o, 0.24), C = at(i + 1, o, 0.24), x = A[0] + (C[0] - A[0]) * t, y = A[1] + (C[1] - A[1]) * t, z = A[2] + (C[2] - A[2]) * t, big = k % 12 === 0; b.bar([[x, y - (big ? 0.12 : 0), z], [x, y + 0.88, z]], big ? 0.022 : 0.007, rail2, big ? 7 : 4); } }
    if (up > 2.6 && Math.floor(run / 13) !== Math.floor((run - L) / 13) && city.kindAt(p[0], p[2]) !== ROAD) { b.beam([p[0], g - 0.2, p[2]], [p[0], p[1] - 0.42, p[2]], 0.4, 0.4, rail2, 0.03); b.slab([p[0], p[1] - 0.72, p[2]], side[i][0], side[i][1], -w, w, 0, 0.3, -0.14, 0.14, rail2, { bevel: 0.015 }); }
  }
}
void path; void TINTED;
