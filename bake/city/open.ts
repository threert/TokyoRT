// What lies open between the houses, by rules: lots that are large enough and can be reached from a street are let as car parks by
// the hour, squares and wide pavements get bands of darker stone, trees in raised beds, benches and lamps, and lawns get grass.
import { rail } from "@threert/sculpt";
import { EMISSIVE, layer } from "../layers.ts";
import { look, type Builder, type Frame, type Look, type V3 } from "./build.ts";
import { uneven } from "./craft.ts";
import { CELL, Dice, GREEN, LOT, PARK, ROAD, WALK, type City } from "./data.ts";
import { overhead } from "./room.ts";
import { floor, one } from "./street.ts";
import { bustle, chart, station, trough } from "./lively.ts";
import { paper, pasted } from "./posts.ts";
import { write, type Plane } from "./text.ts";
import { parkedCar } from "./stands.ts";
import { green, hedgeOf, low } from "./greens.ts";

type Pt = [number, number];
/** A row of bays: `x`, `z` its rear corner, `t` along the row, `n` from the rear to the aisle. */
export type Park = { x: number; z: number; tx: number; tz: number; nx: number; nz: number; bays: number; aisle: number; seed: number; /** At which end the way out to the street is. */ out: number };
export const BAY = 2.5, DEEP = 5;
const G = 27;
/** All car parks of a city. The raster learns of them (`PARK`), so that nothing else is put there. */
export function carParks(city: City): Park[] {
  const { bounds: b } = city.manifest, out: Park[] = [], free = (x: number, z: number) => city.kindAt(x, z) === LOT && !city.buildingAt(x, z);
  for (let j = Math.floor(b.minZ / G); j <= Math.floor(b.maxZ / G); j++) for (let i = Math.floor(b.minX / G); i <= Math.floor(b.maxX / G); i++) {
    const d = new Dice(i, j, 77); if (!d.chance(0.8)) continue; let best: Park | undefined, most = 2;
    for (let k = 0; k < 9; k++) {
      const x = (i + d.next()) * G, z = (j + d.next()) * G; if (!free(x, z) || ![[3.2, 0], [-3.2, 0], [0, 3.2], [0, -3.2]].every(([u, v]) => free(x + u, z + v))) continue;
      // As the houses round it stand.
      const near = city.around(x, z, x, z, 20).flatMap(t => t.buildings).map(q => ({ q, d: Math.hypot(q.x - x, q.z - z) })).filter(o => o.d < 45).sort((p, q) => p.d - q.d).slice(0, 2), ways = new Set<number>(); if (!near.length) continue;
      for (const { q } of near) { let l = 0, a = 0; for (const p of q.polygons) for (let e = 0, r = p[0]; e < r.length; e += 2) { const f = (e + 2) % r.length, h = Math.hypot(r[f] - r[e], r[f + 1] - r[e + 1]); if (h > l) { l = h; a = Math.atan2(r[f + 1] - r[e + 1], r[f] - r[e]); } } for (const s of [0, 1, 2, 3]) ways.add(+(a + s * Math.PI / 2).toFixed(4)); }
      for (const a of ways) {
        const tx = Math.cos(a), tz = Math.sin(a), nx = -tz, nz = tx, at = (u: number, v: number): Pt => [x + tx * u + nx * v, z + tz * u + nz * v], A = 5;
        // One bay's strip, its aisle too, and room to walls on all sides.
        const strip = (u: number) => { for (const e of [0.35, 1.25, 2.15]) for (let v = -1.3; v <= DEEP + A; v += 0.75) { const [px, pz] = at(u + e, v), roomy = v < -0.45 || v > DEEP + A - 0.4; if (city.buildingAt(px, pz) || (!roomy && city.kindAt(px, pz) !== LOT)) return false; } return true; };
        if (!strip(0)) continue; let lo = 0, hi = BAY; while (hi - lo < 9 * BAY && strip(hi)) hi += BAY; while (hi - lo < 9 * BAY && strip(lo - BAY)) lo -= BAY; if (!strip(hi - 0.9)) hi -= BAY; if (!strip(lo - BAY + 0.9)) lo += BAY;
        const bays = Math.round((hi - lo) / BAY); if (bays <= most) continue;
        // How cars get in: along the aisle from an end, or across it.
        const reach = (u: number, v: number, du: number, dv: number) => { for (let s = 0; s < 13; s += 0.7) for (const w of [-1.1, 1.1]) { const [px, pz] = at(u + du * s + dv * w, v + dv * s + du * w); if (city.buildingAt(px, pz)) return false; if (city.kindAt(px, pz) === ROAD) return true; } return false; };
        const m = DEEP + A / 2, way = reach(hi, m, 1, 0) ? 1 : reach(lo, m, -1, 0) ? -1 : reach((lo + hi) / 2, DEEP + A, 0, 1) ? 1 : 0; if (!way) continue;
        // Trees, poles and walls that stand there keep it from being one.
        const inIt = (px: number, pz: number, e: number) => { const dx = px - x, dz = pz - z, u = dx * tx + dz * tz, v = dx * nx + dz * nz; return u > lo - e && u < hi + e && v > -0.3 - e && v < DEEP + A; }, all = city.around(x, z, x, z, 34);
        if (all.some(t => t.props.some(p => p.kind !== 15 && p.kind !== 5 && inIt(p.x, p.z, p.kind === 0 ? 1.2 : 0.2)))) continue;
        if (all.some(t => { const W = t.walls; for (let q = 0; q < W.length; q += 5) for (let s = 0; s <= 6; s++) if (inIt(W[q] + (W[q + 2] - W[q]) * s / 6, W[q + 1] + (W[q + 3] - W[q + 1]) * s / 6, 0)) return true; return false; })) continue;
        const [ox, oz] = at(lo, 0), g = [at(lo, 0), at(hi, 0), at(lo, DEEP + A), at(hi, DEEP + A)].map(p => city.ground(...p)); if (Math.max(...g) - Math.min(...g) > 0.09 * Math.max(hi - lo, 10)) continue;
        // Not over a step in the ground.
        if ([0, 0.25, 0.5, 0.75, 1].some(p => [0, 0.5, 1].some(q => Math.abs(city.ground(...at(lo + (hi - lo) * p, (DEEP + A) * q)) - ((g[0] * (1 - p) + g[1] * p) * (1 - q) + (g[2] * (1 - p) + g[3] * p) * q)) > 0.35))) continue;
        most = bays; best = { x: ox, z: oz, tx, tz, nx, nz, bays, aisle: A, seed: i * 7919 + j, out: way };
      }
    }
    if (!best) continue; out.push(best); const { r } = { r: city.raster }; for (let u = -0.4; u <= best.bays * BAY + 0.4; u += 0.3) for (let v = -0.4; v <= DEEP + best.aisle; v += 0.3) { const px = best.x + best.tx * u + best.nx * v, pz = best.z + best.tz * u + best.nz * v, q = Math.floor((pz - r.z0) / r.step) * r.w + Math.floor((px - r.x0) / r.step); if (r.ground[q] === LOT) r.ground[q] = PARK; }
  }
  return out;
}
const known = new WeakMap<City, Map<string, Park[]>>();
/** The car parks of which some may lie in a rectangle. */
export function parksIn(city: City, x0: number, z0: number, x1: number, z1: number): Park[] {
  const K = 64, key = (x: number, z: number) => `${Math.floor(x / K)},${Math.floor(z / K)}`; let all = known.get(city);
  if (!all) { known.set(city, all = new Map()); for (const p of city.parks ?? carParks(city)) { const k = key(p.x, p.z), l = all.get(k); if (l) l.push(p); else all.set(k, [p]); } }
  const out: Park[] = []; for (let j = Math.floor(z0 / K) - 1; j <= Math.floor(z1 / K) + 1; j++) for (let i = Math.floor(x0 / K) - 1; i <= Math.floor(x1 / K) + 1; i++) for (const p of all.get(`${i},${j}`) ?? []) { const c = [[0, 0], [p.bays * BAY, 0], [0, DEEP + p.aisle], [p.bays * BAY, DEEP + p.aisle]].map(([u, v]) => [p.x + p.tx * u + p.nx * v, p.z + p.tz * u + p.nz * v]); if (Math.max(...c.map(q => q[0])) > x0 - 1 && Math.min(...c.map(q => q[0])) < x1 + 1 && Math.max(...c.map(q => q[1])) > z0 - 1 && Math.min(...c.map(q => q[1])) < z1 + 1) out.push(p); }
  return out;
}
/** What a car park has on its ground: the asphalt, and the lines. */
export function parkPaint(p: Park): { base: Pt[]; lines: Pt[][][] } {
  const at = (u: number, v: number): Pt => [p.x + p.tx * u + p.nx * v, p.z + p.tz * u + p.nz * v], box = (u0: number, u1: number, v0: number, v1: number) => [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)], W = p.bays * BAY, lines: Pt[][][] = [];
  for (let k = 0; k <= p.bays; k++) lines.push([box(k * BAY - 0.045, k * BAY + 0.045, 0.1, DEEP)]); lines.push([box(-0.045, W + 0.045, 0.02, 0.11)]);
  // Its number, to be read from the aisle.
  for (let k = 0; k < p.bays; k++) { const [x, z] = at((k + 0.5) * BAY, DEEP - 0.42); write(undefined, { o: [x, 0, z], tx: p.nz, tz: -p.nx, nx: 0, nz: 0, up: [-p.nx, -p.nz] }, `${k + 1}`, 0, 0, 0.5, 0.52, { font: 3, look: WHITE, into: lines }); }
  return { base: box(-0.3, W + 0.3, -0.3, DEEP + p.aisle), lines };
}

// ---- squares

const PITCH = 5.4, turns = new WeakMap<City, Map<string, number>>();
/** How the houses of a tile stand: the angle that most of their walls have, within a right angle. */
function lie(city: City, x: number, z: number): number {
  const S = city.manifest.tileSize, k = `${Math.floor(x / S)},${Math.floor(z / S)}`; let m = turns.get(city); if (!m) turns.set(city, m = new Map()); const had = m.get(k); if (had !== undefined) return had;
  const sum = new Float64Array(45), t = city.tile(Math.floor(x / S), Math.floor(z / S)); for (const q of t?.buildings ?? []) for (const [r] of q.polygons) for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length, dx = r[j] - r[i], dz = r[j + 1] - r[i + 1], l = Math.hypot(dx, dz); if (l < 5) continue; const a = ((Math.atan2(dz, dx) / Math.PI * 180) % 90 + 90) % 90; sum[Math.floor(a / 2) % 45] += l; }
  let best = 0, most = -1; for (let i = 0; i < 45; i++) { const v = sum[i] + 0.5 * (sum[(i + 1) % 45] + sum[(i + 44) % 45]); if (v > most) { most = v; best = i; } } const a = (best * 2 + 1) / 180 * Math.PI; m.set(k, a); return a;
}
type Field = { at: (i: number, j: number) => Pt; open: (i: number, j: number) => boolean; range: [number, number, number, number]; a: number };
/** A square's net of stones, five metres and a half to a mesh, and which meshes are paved all round. */
function net(city: City, x0: number, z0: number): Field {
  const a = lie(city, x0 + 1, z0 + 1), c = Math.cos(a), s = Math.sin(a), at = (i: number, j: number): Pt => [(i * c - j * s) * PITCH, (i * s + j * c) * PITCH], memo = new Map<number, boolean>(), paved = (x: number, z: number) => city.kindAt(x, z) === WALK && !city.buildingAt(x, z);
  const open = (i: number, j: number) => { const k = i * 100003 + j; let v = memo.get(k); if (v === undefined) { const [x, z] = at(i + 0.5, j + 0.5); v = paved(x, z); for (let q = 0; q < 14 && v; q++) { const f = q * Math.PI / 7; v = paved(x + Math.cos(f) * 4.5, z + Math.sin(f) * 4.5) && paved(x + Math.cos(f) * 2.4, z + Math.sin(f) * 2.4); } memo.set(k, v); } return v; };
  const q = [[0, 0], [CELL, 0], [0, CELL], [CELL, CELL]].map(([u, v]) => [((x0 + u) * c + (z0 + v) * s) / PITCH, (-(x0 + u) * s + (z0 + v) * c) / PITCH]);
  return { at, open, a, range: [Math.floor(Math.min(...q.map(p => p[0]))) - 1, Math.floor(Math.min(...q.map(p => p[1]))) - 1, Math.ceil(Math.max(...q.map(p => p[0]))) + 1, Math.ceil(Math.max(...q.map(p => p[1]))) + 1] };
}
/** The bands of darker stone in the squares of a cell. */
export function bands(city: City, x0: number, z0: number): Pt[][] {
  const { at, open, range: [i0, j0, i1, j1] } = net(city, x0, z0), out: Pt[][] = [], w = 0.225 / PITCH;
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    if (open(i, j) || open(i, j - 1)) out.push([at(i - w, j - w), at(i + 1 + w, j - w), at(i + 1 + w, j + w), at(i - w, j + w)]);
    if (open(i, j) || open(i - 1, j)) out.push([at(i - w, j - w), at(i + w, j - w), at(i + w, j + 1 + w), at(i - w, j + 1 + w)]);
  }
  return out;
}

const YELLOW = look(0xe3b112, layer.paint, 0.45), DARK = look(0x1c1d1e, layer.paint, 0.5), WHITE = look(0xf0efea, layer.paint, 0.45), REAR = look(0x9a9f9e, layer.metal, 0.5, 0.5), POST = look(0xb4b8b8, layer.metal, 0.45, 0.6);
export function openGround(b: Builder, city: City, free: (x: number, z: number, r: number) => boolean, take: (x: number, z: number, r: number) => void) {
  const x0 = b.ox, z0 = b.oz, here = (x: number, z: number) => x >= x0 && x < x0 + CELL && z >= z0 && z < z0 + CELL;
  const parking = b.placed.length;
  for (const p of parksIn(city, x0, z0, x0 + CELL, z0 + CELL)) {
    const d = new Dice(p.seed, p.bays), at = (u: number, v: number): Pt => [p.x + p.tx * u + p.nx * v, p.z + p.tz * u + p.nz * v], y = (x: number, z: number) => city.ground(x, z) + 0.1, turn = Math.atan2(p.nx, p.nz), W = p.bays * BAY, full = d.range(0.35, 0.85), flaps = d.chance(0.7), put = (piece: string, u: number, v: number, t = 0, o = {}) => { const [x, z] = at(u, v); if (here(x, z)) b.put(piece, x, y(x, z), z, turn + t, o); };
    for (let k = 0; k < p.bays; k++) {
      const m = (k + 0.5) * BAY, car = parkedCar(d), way = d.chance(0.6), there = d.chance(full), e = d.range(-0.16, 0.16), skew = d.range(-0.035, 0.035), deep = 0.75 + car.long / 2 + d.range(-0.1, 0.25);
      for (const s of [-0.48, 0.48]) put("open.stop", m + s, 0.62); if (flaps) put("open.flap", m, 2.35);
      if (there) put(car.piece, m + e, deep, (way ? Math.PI / 2 : -Math.PI / 2) + skew, { tint: car.tint });
    }
    // A rail where the next plot begins.
    for (let u = 1; u < W; u += 2) { const [x, z] = at(u, -0.22), [bx, bz] = at(u, -0.85); if (here(x, z) && !city.buildingAt(bx, bz)) { b.put("road.guardpipe", x, y(x, z), z, turn, { tint: 0xd6a81c }); const [ax, az] = at(u - 1, -0.22), [cx, cz] = at(u + 1, -0.22); b.fences.push([ax, az, cx, cz]); } }
    const e = p.out > 0 ? W + 0.12 : -0.12; put("open.machine", e, 4.1, p.out > 0 ? -Math.PI / 2 : Math.PI / 2, { tint: d.pick([0xd8b020, 0xd8b020, 0xc8412c, 0x2f6db5]) });
    { const [x, z] = at(e, DEEP + 0.1); if (here(x, z)) board(b, d, x, y(x, z), z, p.tx * p.out, p.tz * p.out, p.bays); }
  }
  b.trace?.tag(b.placed, parking, { location: "parking" });
  // Squares: nothing in the way of those who walk along the bands.
  const { at, open, a, range: [i0, j0, i1, j1] } = net(city, x0, z0);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    if ((i ^ j) & 1) continue; const [x, z] = at(i, j); if (x < x0 - 6 || z < z0 - 6 || x > x0 + CELL + 6 || z > z0 + CELL + 6) continue; const room = (r: number) => { for (let k = 0; k < 14; k++) { const a = k * Math.PI / 7, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (city.kindAt(px, pz) !== WALK || city.buildingAt(px, pz)) return false; } return true; }; if (!room(1.6) || !room(3.6)) continue;
    const d = new Dice(x, z, 3), live = Math.max(bustle(city, x, z), Math.min(0.8, 1.2 - station(city, x, z).far / 200)); /* Between the first places are others, where much goes on. */ if (i & 1 && !d.chance(live * 1.1)) continue; if (!free(x, z, 1.9)) continue;
    const what = d.weigh([[5, "tree"], [2.2, "bench"], [1.6, "lamp"], [2.4 - 1.8 * live, ""], [live > 0.15 ? 1.3 : 0.3, "art"], [0.5, "map"], [0.35, "clock"], [1.4, "hedge"], [live > 0.3 && room(5) ? 1.1 : 0, "kiosk"]] as const), y = floor(city, x, z), turn = -a; if (!what || (what === "kiosk" && !free(x, z, 3))) continue; take(x, z, what === "kiosk" ? 2.6 : 1.6); if (!here(x, z)) continue;
    if (what === "tree" && overhead(city, x, z) === Infinity) {
      b.put("open.bed", x, y, z, turn, { tint: d.pick([0xffffff, 0xe8e2d8, 0xd6d8da]) }); const kind = one(d.pick(["zelkova", "camphor", "ginkgo", "cherry"]), x, z), s = d.range(0.72, 0.95), t = d.range(0, 6.28), size = { sx: s * 0.92, sy: s, sz: s * 0.92 }, c = (v: number) => Math.min(255, Math.round(v * d.range(0.88, 1.06)));
      b.put(`tree.${kind}`, x, y + 0.36, z, t, size); b.put(`leaf.${kind}`, x, y + 0.36, z, t, { ...size, tint: c(238) << 16 | c(235) << 8 | c(220) }); const bed = d.next(); for (let k = 0; k < 4; k++) { const f = k * Math.PI / 2 + Math.PI / 4 - a, r = 0.62; b.put(low(d, bed), x + Math.sin(f) * r, y + 0.37, z + Math.cos(f) * r, d.range(0, 6.28), { s: d.range(0.6, 0.76), tint: d.pick([0xe6f0d8, 0xffffff, 0xf0ead0]) }); }
      for (const f of [0, 1]) if (d.chance(0.6)) { const w = -a + f * Math.PI; b.put("open.seat", x + Math.sin(w) * 1.52, y, z + Math.cos(w) * 1.52, w); }
    } else if (what === "bench") for (const s of [-1, 1]) b.put("open.seat", x + Math.cos(-a) * s * 1.05, y, z - Math.sin(-a) * s * 1.05, turn);
    else if (what === "lamp") b.put("road.lamp", x, y, z, turn, { tint: 0x2e3532 });
    else if (what === "art") b.put(station(city, x, z).far < 260 && d.chance(0.5) ? "art.dog" : "art.knot", x, y, z, turn + d.int(4) * Math.PI / 2, { tint: d.pick([0xffffff, 0xe2dccf, 0xbdb8ae]) });
    else if (what === "map") chart(b, city, x, y, z, turn + d.int(4) * Math.PI / 2);
    else if (what === "kiosk") kiosk(b, d, x, y, z, turn + d.int(4) * Math.PI / 2);
    else if (what === "clock") b.put("open.clock", x, y, z, turn);
    else if (what === "hedge") for (const s of [-1, 1]) { const w = turn, px = x + Math.cos(w) * s * 0.96, pz = z - Math.sin(w) * s * 0.96; trough(b, d, px, y, pz, w, d.pick([0xcfccc4, 0xc2beb4, 0xd6d3ca])); }
  }
  // Grass: patches a pace and a half wide, each turned its own way, thin where people walk.
  if (city.around(x0, z0, x0 + CELL, z0 + CELL).some(t => t.areas.some(o => o.kind === 5 || o.kind === 6))) {
    const S = 1.15; for (let j = 0; j < CELL / S; j++) for (let i = 0; i < CELL / S; i++) {
      const d = new Dice(x0 + i, z0 + j, 11), x = x0 + (i + d.next()) * S, z = z0 + (j + d.next()) * S; if (!here(x, z) || ![[0, 0], [0.62, 0], [-0.62, 0], [0, 0.62], [0, -0.62]].every(([u, v]) => city.kindAt(x + u, z + v) === GREEN && !city.buildingAt(x + u, z + v))) continue;
      const t = turf(x, z); if (d.next() > t * 1.25 + 0.05) continue; const s = d.range(0.85, 1.2), g = Math.round((150 + 45 * d.next()) * uneven(x * 0.11, z * 0.11, 13, 0.25)); b.put(t > 0.55 && d.chance(0.86) ? "leaf.weed.lawn" : "leaf.weed.thin", x, floor(city, x, z) - 0.004, z, d.range(0, 6.28), { sx: s, sz: s, sy: s * (0.55 + 0.35 * t), tint: /* As green as the ground between them. */ Math.round(g * 0.86) << 16 | g << 8 | Math.round(g * 0.74) });
    }
  }
}
/** A bank that is too steep to pave is planted: shrubs close together, weeds between them. */
export function slopes(b: Builder, city: City) {
  const x0 = b.ox, z0 = b.oz, S = 1.05, e = 0.35; for (let j = 0; j < CELL / S; j++) for (let i = 0; i < CELL / S; i++) {
    const d = new Dice(x0 + i, z0 + j, 17), x = x0 + (i + d.next()) * S, z = z0 + (j + d.next()) * S; if (x >= x0 + CELL || z >= z0 + CELL || !city.stepped(x, z)) continue;
    if (![[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]].every(([u, v]) => { const k = city.kindAt(x + u, z + v); return (k === LOT || k === GREEN) && !city.buildingAt(x + u, z + v); })) continue;
    const gx = (city.ground(x + e, z) - city.ground(x - e, z)) / e / 2, gz = (city.ground(x, z + e) - city.ground(x, z - e)) / e / 2, rise = Math.hypot(gx, gz); if (rise < 0.26 || rise > 0.85) continue;
    const y = city.ground(x, z), t = uneven(x * 0.5, z * 0.5, 7, 0.5), g = Math.round(205 + 50 * d.next()), tint = g << 16 | g << 8 | Math.round(g * 0.9), turn = d.range(0, 6.28);
    if (d.chance(0.5 * t)) { const s = d.range(0.9, 1.5); b.put(low(d), x, y - 0.05, z, turn, { s, tint }); } else { const s = d.range(0.9, 1.3); b.put(d.chance(0.6) ? "leaf.weed.lawn" : "leaf.weed.thin", x, y - 0.03, z, turn, { sx: s, sz: s, sy: s * d.range(0.9, 1.5), tint }); }
  }
}
/** A stand on a square: papers, flowers, drinks, sold over a counter on three sides under a roof with round corners. */
function kiosk(b: Builder, d: Dice, x: number, y: number, z: number, turn: number) {
  const c = Math.cos(turn), s = Math.sin(turn), P = (u: number, w: number): Pt => [x + c * u + s * w, z - s * u + c * w], A = 1.7, B = 1.15, way = rail([P(-A, -B), P(-A, B), P(A, B), P(A, -B)], { closed: true, radius: 0.32, tolerance: 0.003 }), up = (v: number): Frame => ({ o: [0, y + v, 0], x: [1, 0, 0], y: [0, 0, 1], z: [0, 1, 0] }), [ground, ink] = d.pick([[0x1f5a48, 0xf3ead2], [0x7a2420, 0xf6eeda], [0x22405f, 0xf3f1ea], [0xd8b23a, 0x26282a]] as const), body = look(ground, layer.paint, 0.42), metal = look(0xb9bdbf, layer.metal, 0.35, 0.7), dark = look(0x26282a, layer.paint, 0.6), H = 2.35;
  b.sweep(way, rail([[-0.05, 0.12], [0.03, 0.12], [0.03, -0.3]], { radius: i => i === 1 ? 0.012 : 0 }), look(0x5b5854, layer.granite, 0.6), { at: up(0) }); b.sweep(way, rail([[0, 0.98], [0, 0.12]]), body, { at: up(0) }); b.sweep(way, rail([[-0.3, 1.03], [0.16, 1.03], [0.16, 0.99], [-0.02, 0.97]], { radius: i => i === 1 || i === 2 ? 0.012 : 0 }), metal, { at: up(0) });
  for (const v of [0.3, 0.52, 0.74]) b.sweep(way, rail([[-0.002, v + 0.012], [0.014, v + 0.01], [0.014, v - 0.01], [-0.002, v - 0.012]]), look(ink, layer.paint, 0.45), { at: up(0) });
  // The counter is made of sheets, with joints between them, a plinth that shoes have scraped, and what the keeper has stuck to it.
  { const q = new Dice(Math.round(x * 4), Math.round(z * 4), 323), seam = look(0x141414, layer.paint, 0.8); for (const a of [0, 1, 2, 3]) { const t = turn + a * Math.PI / 2, nx = Math.sin(t), nz = Math.cos(t), half = a & 1 ? B : A, out = a & 1 ? A : B, p: Plane = { o: [x + nx * out, y, z + nz * out], tx: nz, tz: -nx, nx, nz }, E = half - 0.36, k = a & 1 ? 2 : 3; for (let i = 0; i <= k; i++) { const u = -E + 2 * E * i / k; b.slab(p.o, p.tx, p.tz, u - 0.002, u + 0.002, 0.13, 0.97, 0, 0.0008, seam, { bevel: 0 }); for (const v of [0.2, 0.9]) for (const e of [-0.03, 0.03]) b.slab(p.o, p.tx, p.tz, u + e - 0.006, u + e + 0.006, v - 0.006, v + 0.006, 0, 0.004, metal, { bevel: 0.002 }); }
    for (let i = 0; i < k; i++) { const u = -E + 2 * E * (i + 0.5) / k; if (q.chance(0.55)) paper(b, p, u + q.range(-0.1, 0.1), 0.63 + q.range(-0.05, 0.05), 0.21, 0.297, q.pick(["covers", "notices", "covers"] as const), q, q.range(-0.03, 0.03), 0.016); if (q.chance(0.6)) paper(b, p, u + q.range(-0.25, 0.25), 1.0, 0.2, 0.1, "prices", q, q.range(-0.05, 0.05), 0.166); } pasted(b, p, -E, E, 0.32, 0.9, q.int(4), q); } }
  // Walls of goods back to back, posts, and the roof with its board all round.
  const say = d.pick(["KIOSK", "売店", "花", "新聞・雑誌", "たばこ"]), put = (piece: string, u: number, w: number, v: number, t = 0, o = {}) => { const [px, pz] = P(u, w); b.put(piece, px, y + v, pz, turn + t, o); };
  if (say === "花") for (let i = 0; i < 13; i++) { const a = i / 13 * 6.283, u = Math.max(-1.35, Math.min(1.35, Math.cos(a) * 1.75)), w = Math.max(-0.82, Math.min(0.82, Math.sin(a) * 1.3)), h = d.range(0.42, 0.62); put("prop.pot", u, w, 1.03, 0, { s: 0.62, tint: d.pick([0x8a4a33, 0xb9b2a4, 0x4b4a48]) }); put(d.pick(["leaf.mound1", "leaf.mound2", "leaf.camellia"]) === "leaf.mound2" ? "leaf.mound2" : "leaf.mound1", u, w, 1.2, a, { sx: h, sz: h, sy: h * d.range(0.9, 1.5), tint: d.pick([0xffffff, 0xf0c8d0, 0xf4e2a8, 0xdfe8d0, 0xe8b8c8]) }); }
  else { const goods = say === "酒" ? ["in.liquor"] : ["in.covers", "in.wall", "in.wall2"]; for (const u of [-0.62, 0.62]) for (const s of [1, -1]) put(d.pick(goods), u, s * 0.06, 0.16, s > 0 ? 0 : Math.PI, { sy: 0.98 }); for (const s of [1, -1]) put(d.pick(goods), s * 1.24, 0, 0.16, s * Math.PI / 2, { sx: 0.72, sy: 0.98 }); }
  for (const [u, w] of [[-A + 0.1, -B + 0.1], [A - 0.1, -B + 0.1], [A - 0.1, B - 0.1], [-A + 0.1, B - 0.1]]) { const [px, pz] = P(u, w); b.bar([[px, y + 1, pz], [px, y + H, pz]], 0.035, metal, 10); }
  const deck = (v: number, m: Look, over = false) => b.sheet([Float32Array.from([[-A + 0.02, -B + 0.3], [-A + 0.02, B - 0.3], [-A + 0.3, B - 0.02], [A - 0.3, B - 0.02], [A - 0.02, B - 0.3], [A - 0.02, -B + 0.3], [A - 0.3, -B + 0.02], [-A + 0.3, -B + 0.02]].flatMap(([u, w]) => { const [px, pz] = P(u, w); return [px, y + v, pz]; }))], m, 0, over);
  b.sweep(way, rail([[-0.35, H + 0.62], [0.36, H + 0.5], [0.42, H + 0.44], [0.42, H + 0.02], [0.38, H], [-0.35, H]], { radius: i => i > 0 && i < 5 ? 0.03 : 0 }), body, { at: up(0) }); deck(H + 0.62, dark); deck(H + 0.001, look(0xe9e6dc, layer.paint, 0.6), true);
  b.glows.sheet([Float32Array.from([[-1, -0.6], [-1, 0.6], [1, 0.6], [1, -0.6]].flatMap(([u, w]) => { const [px, pz] = P(u, w); return [px, y + H - 0.03, pz]; }))], look(0xffe6c0, EMISSIVE, 0.5, 0.5), 0, true);
  for (const w of [0.8, -0.8]) { const [px, pz] = P(0, w); b.put("in.spots", px, y + H, pz, 0); }
  for (const a of [0, 1, 2, 3]) { const t = turn + a * Math.PI / 2, nx = Math.sin(t), nz = Math.cos(t), out = (a & 1 ? A : B) + 0.421; write(b, { o: [x + nx * out, 0, z + nz * out], tx: nz, tz: -nx, nx, nz }, say, 0, y + H + 0.23, a & 1 ? 1.4 : 2.2, 0.27, { font: 3, look: look(ink, layer.paint, 0.4), raise: 0.012 }); }
  // What does not find room inside stands before it.
  for (const u of [-1.1, 1.1]) if (d.chance(0.6)) { const [px, pz] = P(u, B + 0.5); b.put(d.pick(["in.wagon", "foot.pots2", "in.wagon2"]), px, y, pz, turn); }
}
const wave = (x: number, z: number) => Math.sin(x * 0.71 + 1.7 * Math.sin(z * 0.37)) * Math.sin(z * 0.83 + 1.3 * Math.sin(x * 0.29));
/** How well the grass stands, 0 to 1. */
export const turf = (x: number, z: number) => Math.min(1, Math.max(0, 0.72 + 0.3 * wave(x * 0.32, z * 0.32) + 0.2 * wave(x * 1.1 + 5, z * 1.1)));

/** What it costs to leave a car there, on two posts. */
function board(b: Builder, d: Dice, x: number, y: number, z: number, nx: number, nz: number, bays: number) {
  const tx = nz, tz = -nx, F: Frame = { o: [x, y, z], x: [tx, 0, tz], y: [0, 1, 0], z: [nx, 0, nz] }, W = 1.0, H = 1.9, v = 2.55, name = d.pick(["ミドリパーク", "まちかど駐車場", "パーキング・オカ", "24パーク"]), main = d.pick([YELLOW, YELLOW, look(0x1d57a8, layer.paint, 0.45), look(0xc23a22, layer.paint, 0.45)]), ink = main === YELLOW ? DARK : WHITE;
  for (const s of [-0.36, 0.36]) b.bar([[x + tx * s, y - 0.1, z + tz * s], [x + tx * s, y + 3.45, z + tz * s]], 0.03, POST, 9);
  b.plate(F, 0, v, W, H, 0.032, 0.062, 0.03, 0.004, REAR); b.plate(F, 0, v, W - 0.02, H - 0.02, 0.06, 0.0645, 0.028, 0.001, WHITE); b.plate(F, 0, v + 0.5, W - 0.04, H / 2 - 0.1, 0.062, 0.067, 0.024, 0.001, main);
  const say = (t: string, u: number, up: number, w: number, h: number, m: Look, f = 3) => write(b, { o: [x + nx * 0.0675, 0, z + nz * 0.0675], tx, tz, nx, nz }, t, u, y + v + up, w, h, { font: f, look: m, raise: 0.0015 }), low = (t: string, u: number, up: number, w: number, h: number, m: Look) => write(b, { o: [x + nx * 0.065, 0, z + nz * 0.065], tx, tz, nx, nz }, t, u, y + v + up, w, h, { font: 3, look: m, raise: 0.0015 });
  say("P", -0.2, 0.56, 0.5, 0.58, ink); say("24h", 0.24, 0.62, 0.36, 0.2, ink); say(`${bays}台`, 0.24, 0.38, 0.34, 0.17, ink); say(name, 0, 0.17, 0.86, 0.12, ink, 1);
  const price = d.pick([200, 300, 300, 400]), max = d.pick([900, 1200, 1500, 1800]); low("8:00-22:00", -0.2, -0.08, 0.46, 0.09, DARK); low(`${d.pick([20, 30, 40, 60])}分`, -0.24, -0.27, 0.36, 0.17, DARK); low(`${price}円`, 0.2, -0.25, 0.44, 0.22, look(0xc4261a, layer.paint, 0.45)); low("最大料金", -0.24, -0.6, 0.4, 0.12, DARK); low(`${max}円`, 0.2, -0.6, 0.46, 0.2, look(0xc4261a, layer.paint, 0.45)); low("入庫後24時間", 0, -0.83, 0.6, 0.08, DARK);
}
