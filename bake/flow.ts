// node bake/flow.ts <tiles dir> <out> [metres of the raster]: what the city shows of its life from afar: the ways that cars take, as posts every 8 m;
// the cars on them; street lamps; and the red lights on top of high buildings, in squares of 2 km. And a map of the ground, 16 m
// to a point: its height, and how bright the lamps make the streets there.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { DataUtils } from "three";
import { City, Dice } from "./city/data.ts";
import { highways } from "./city/highway.ts";
import { replaced } from "./city/landmarks.ts";
import { DISTRICT } from "./city/afar-worker.ts";

const [tiles, out = "city", raster = "1"] = process.argv.slice(2), city = new City(tiles), STEP = 8, LONG = 1600; city.number(); city.rasterize(+raster);
type P = [number, number, number];
type Line = { pts: P[]; one: boolean; lanes: number; speed: number; rank: number; up: boolean };
const RANK: Record<string, [number, number]> = { trunk: [5, 13], primary: [5, 12], secondary: [4, 11], tertiary: [3, 9], unclassified: [1, 7], residential: [0, 6], trunk_link: [3, 9], primary_link: [3, 9], secondary_link: [3, 8], tertiary_link: [2, 8] };
const lines: Line[] = [], lamps: number[] = [];
// Streets: edges that lead on from each other without a bend are one way.
for (const { edges } of city.read("roads.json") as { edges: { a: number; b: number; highway: string; oneway: number; lanes: number; tunnel: number; flyover: number; pts: number[] }[] }[]) {
  const own = edges.filter(e => RANK[e.highway] && !e.tunnel && !e.flyover && e.pts.length >= 6), at = new Map<number, typeof own>(), done = new Set<object>(); for (const e of own) for (const n of [e.a, e.b]) { const l = at.get(n); if (l) l.push(e); else at.set(n, [e]); }
  const points = (e: (typeof own)[number], turned: boolean) => { const p: P[] = []; for (let i = 0; i < e.pts.length; i += 3) p.push([e.pts[i], e.pts[i + 1], e.pts[i + 2]]); return turned ? p.reverse() : p; };
  const way = (a: P, b: P) => { const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [(b[0] - a[0]) / l, (b[2] - a[2]) / l]; }, long = (p: P[]) => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][2] - p[i - 1][2]); return l; };
  for (const e of [...own].sort((a, b) => RANK[b.highway][0] - RANK[a.highway][0])) {
    if (done.has(e)) continue; done.add(e); let pts = points(e, false), l = long(pts), end = e.b; const rank = RANK[e.highway];
    const next = (n: number, ahead: number[], forward: boolean) => { let best: [(typeof own)[number], P[]] | undefined, most = 0.86; for (const f of at.get(n) ?? []) { if (done.has(f) || !!f.oneway !== !!e.oneway || Math.abs(RANK[f.highway][0] - rank[0]) > 1) continue; const turned = forward ? f.b === n : f.a === n; if (f.oneway && turned) continue; const p = points(f, turned), d = forward ? way(p[0], p[1]) : way(p[p.length - 2], p[p.length - 1]), c = d[0] * ahead[0] + d[1] * ahead[1]; if (c > most) { most = c; best = [f, p]; } } return best; };
    while (l < LONG) { const f = next(end, way(pts[pts.length - 2], pts[pts.length - 1]), true); if (!f) break; done.add(f[0]); pts.push(...f[1].slice(1)); l += long(f[1]); end = f[0].b === end ? f[0].a : f[0].b; }
    let from = e.a; while (l < LONG) { const f = next(from, way(pts[0], pts[1]), false); if (!f) break; done.add(f[0]); pts = [...f[1].slice(0, -1), ...pts]; l += long(f[1]); from = f[0].a === from ? f[0].b : f[0].a; }
    lines.push({ pts: pts.map(([x, , z]) => [x, city.ground(x, z), z]), one: !!e.oneway, lanes: Math.max(1, e.lanes || (e.oneway ? 1 : rank[0] > 3 ? 4 : 2)), speed: rank[1], rank: rank[0], up: false });
  }
}
for (const w of highways(city).ways) lines.push({ pts: w.posts.map(p => [p.x, p.y, p.z]), one: w.one, lanes: w.lanes, speed: w.link ? 11 : 18, rank: w.link ? 3 : 6, up: true });

type Square = { x: number; z: number; cars: number[]; lamps: number[]; beacons: number[] };
const squares = new Map<string, Square>(), square = (x: number, z: number) => { const X = Math.floor(x / DISTRICT), Z = Math.floor(z / DISTRICT), k = `${X}_${Z}`; let s = squares.get(k); if (!s) squares.set(k, s = { x: X, z: Z, cars: [], lamps: [], beacons: [] }); return s; };
// Usual colours of cars: a third white, then black and greys.
const PAINT = [0xe9eaea, 0xe9eaea, 0xdedfe0, 0x17181a, 0x17181a, 0x8d9194, 0x6c7074, 0xb9bdc0, 0x24324a, 0x7a1e1e, 0x39424a, 0x2d4a63], TAXI = [0x16181d, 0xf0c22a, 0x1f2a36, 0x2f8f5b];
const posts: number[] = []; let km = 0, cars = 0, lit = 0, high = 0;
for (const l of lines) {
  const even: P[] = []; let rest = 0; for (let i = 1; i < l.pts.length; i++) { const a = l.pts[i - 1], b = l.pts[i], L = Math.hypot(b[0] - a[0], b[2] - a[2]); if (L < 1e-3) continue; for (; rest < L; rest += STEP) { const k = rest / L; even.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]); } rest -= L; }
  if (even.length < 4) continue; const L = (even.length - 1) * STEP, mid = even[even.length >> 1], d = new Dice(mid[0], mid[2], 7), sq = square(mid[0], mid[2]); km += L / 1000;
  const wide = 3.2, half = l.lanes * wide / 2;
  // Lamps: on both sides by turns, closer on the greater streets.
  if (!l.up || l.rank > 3) { const each = l.rank >= 3 ? 34 : 42; for (let s = d.range(4, each), k = 0; s < L; s += each * d.range(0.9, 1.1), k++) { const i = Math.min(even.length - 2, Math.floor(s / STEP)), a = even[i], b = even[i + 1], f = s / STEP - i, dx = (b[0] - a[0]) / STEP, dz = (b[2] - a[2]) / STEP, side = (l.one && l.rank >= 3 ? 1 : k % 2 ? 1 : -1) * (half + (l.up ? 0.4 : 2)), x = a[0] + (b[0] - a[0]) * f - dz * side, z = a[2] + (b[2] - a[2]) * f + dx * side; square(x, z).lamps.push(x, a[1] + (b[1] - a[1]) * f + (l.rank >= 3 ? 8.6 : 5.2), z, l.up ? 1 : l.rank >= 3 ? d.chance(0.75) ? 0 : 1 : d.chance(0.6) ? 0.35 : 0); lit++; } }
  if (l.rank < 1) continue; const first = posts.length / 4; for (const p of even) posts.push(p[0], p[1], p[2], 0);
  // Cars, in bunches as the lights let them go.
  const gap = l.rank >= 6 ? 30 : l.rank >= 5 ? 24 : l.rank === 4 ? 30 : l.rank === 3 ? 44 : 130;
  for (const way of l.one ? [1] : [1, -1]) for (let lane = 0; lane < (l.one ? Math.min(l.lanes, 4) : Math.max(1, l.lanes >> 1)); lane++) for (let s = d.range(0, gap); s < L; s += gap * (d.chance(0.3) ? d.range(1.6, 3.4) : d.range(0.3, 0.9))) {
    // On the left, as everybody drives here.
    const side = l.one ? -half + (lane + 0.5) * wide : -(lane + 0.5) * wide, big = d.weigh([[78, 0], [9, 1], [9, 2], [4, 3]] as const), size = [[4.5, 1.45, 1.76], [4.6, 1.95, 1.8], [6.6, 3.0, 2.2], [10.6, 3.1, 2.5]][big], c = big === 0 && d.chance(0.16) ? d.pick(TAXI) : big === 3 ? d.pick([0x2f8f5b, 0xd8c070, 0xe9e9e6, 0x4a7ab8]) : big === 2 ? d.pick([0xe9e9e6, 0xe9e9e6, 0xb9bdc0, 0x3a6ea8]) : d.pick(PAINT);
    sq.cars.push(first, even.length - 1, way > 0 ? s : L - s, l.speed * way * (1 - lane * 0.05), side, c, ...size); cars++;
  }
}
for (const t of city.manifest.tiles) for (const q of city.tile(t.x, t.z)!.buildings) if (q.height > 60 && !replaced(q)) {
  const p = q.polygons[0][0], n = p.length / 2, y = q.base + q.height + 1.2; let far = -1, a = 0; for (let i = 0; i < n; i++) { const e = Math.hypot(p[i * 2] - q.x, p[i * 2 + 1] - q.z); if (e > far) { far = e; a = i; } } let b = a, most = -1; for (let i = 0; i < n; i++) { const e = Math.hypot(p[i * 2] - p[a * 2], p[i * 2 + 1] - p[a * 2 + 1]); if (e > most) { most = e; b = i; } }
  for (const i of [a, b]) { square(q.x, q.z).beacons.push(q.x + (p[i * 2] - q.x) * 0.94, y, q.z + (p[i * 2 + 1] - q.z) * 0.94, new Dice(q.x, q.z).next()); high++; }
}
for (const [x, y, z] of [[4067.5, city.ground(4067.5, 3440.5) + 333.5, 3440.5], [9962, 636, -2274]]) square(x, z).beacons.push(x, y, z, 0);
// One file: posts, then for each square its cars (9 numbers each), lamps and beacons (4 each).
const parts: Float32Array[] = [Float32Array.from(posts)]; let end = posts.length; const list = [...squares.values()].map(s => { const o = { x: s.x, z: s.z, cars: [end, s.cars.length / 9], lamps: [end + s.cars.length, s.lamps.length / 4], beacons: [end + s.cars.length + s.lamps.length, s.beacons.length / 4] }; for (const v of [s.cars, s.lamps, s.beacons]) { parts.push(Float32Array.from(v)); end += v.length; } return o; });
writeFileSync(join(out, "flow.bin"), Buffer.concat(parts.map(p => Buffer.from(p.buffer, p.byteOffset, p.byteLength)))); writeFileSync(join(out, "flow.json"), JSON.stringify({ step: STEP, posts: posts.length / 4, squares: list }));
console.log(`${km.toFixed(0)} km of ways, ${cars} cars, ${lit} lamps, ${high} red lights, ${squares.size} squares, ${(end * 4 / 1e6).toFixed(1)} MB`);
{
  const M = 16, T = city.manifest.tiles.map(t => [t.x, t.z]), S = city.manifest.tileSize, x0 = Math.min(...T.map(t => t[0])) * S, z0 = Math.min(...T.map(t => t[1])) * S, w = (Math.max(...T.map(t => t[0])) + 1) * S / M - x0 / M, h = (Math.max(...T.map(t => t[1])) + 1) * S / M - z0 / M, light = new Float32Array(w * h), out2 = new Uint16Array(w * h * 2);
  for (const s of squares.values()) for (let i = 0; i < s.lamps.length; i += 4) { const u = (s.lamps[i] - x0) / M - 0.5, v = (s.lamps[i + 2] - z0) / M - 0.5, y = s.lamps[i + 1] - city.ground(s.lamps[i], s.lamps[i + 2]), strong = y > 12 ? 0.25 : y > 7 ? 1 : 0.4; for (let b = -2; b <= 3; b++) for (let a = -2; a <= 3; a++) { const X = Math.floor(u) + a, Z = Math.floor(v) + b; if (X >= 0 && Z >= 0 && X < w && Z < h) light[Z * w + X] += strong * Math.exp(-((X - u) ** 2 + (Z - v) ** 2) / 1.7); } }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { out2[(j * w + i) * 2] = DataUtils.toHalfFloat(city.ground(x0 + (i + 0.5) * M, z0 + (j + 0.5) * M)); out2[(j * w + i) * 2 + 1] = DataUtils.toHalfFloat(1 - Math.exp(-light[j * w + i] * 1.1)); }
  writeFileSync(join(out, "ground.bin"), Buffer.concat([Buffer.from(Int32Array.of(w, h, x0, z0, M).buffer), Buffer.from(out2.buffer)])); console.log(`ground ${w} × ${h}`);
}
