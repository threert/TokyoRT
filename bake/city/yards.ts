// Ground that nobody has built on. The map has no word for it, and one floor for all of it is what a drawn city is recognised by: in a
// real one every plot belongs to the house that stands on it, and its owner has paved it, tarred it, cast it or left it to gravel, has
// put something along the line where the street begins, and uses the rest. So each square metre goes to the house from which one gets
// there first, and everything else follows from that house and its dice.
import { layer } from "../layers.ts";
import { look, type Builder, type Look } from "./build.ts";
import { bikes, trough } from "./lively.ts";
import { CELL, Dice, LOT, PARK, ROAD, WALK, type Building, type City } from "./data.ts";
import type { Multi, Pt } from "./cut.ts";
import { low } from "./greens.ts";
import { one } from "./street.ts";
import { parkedCar } from "./stands.ts";
import { overhead } from "./room.ts";

export type Floor = "paved" | "asphalt" | "slab" | "gravel";
export type Yard = { id: number; floor: Floor; look: Look; /** Its outline, which runs on under the house and over the street: to be cut to what is open. */ area: Multi };
type Plan = { yards: Yard[]; /** By square metre: whose it is, how far the wall is, which way it lies. */ whose: (x: number, z: number) => number; far: (x: number, z: number) => number; wall: (x: number, z: number) => Pt };

const REACH = 15, M = REACH + 5, N = CELL + 2 * M, BLOCKS: [number, number][] = [[0x8f8a82, layer.paverSlab], [0x9a7f6d, layer.paverBlock], [0x77736e, layer.stonePave], [0x7d7873, layer.paverSlab], [0xa0968a, layer.stonePave], [0x86796f, layer.paverBlock], [0xa39d94, layer.paverSlab]];
const home = (q: Building) => q.usage === 411 || (q.height < 7.5 && q.usage !== 402);
/** What the owner of a house has on his ground. */
export function floorOf(q: Building | undefined, id: number): { floor: Floor; look: Look } {
  const d = new Dice(id, 307), t = d.range(0.86, 1.06), toned = (c: number, l: number, r: number): Look => { const m = look(c, l, r); return { ...m, tint: m.tint.map(v => Math.min(255, v * t)) as Look["tint"] }; };
  const floor = q && home(q) ? d.weigh([[3.4, "slab"], [2.6, "asphalt"], [2, "gravel"], [2, "paved"]] as const) : d.weigh([[4.6, "paved"], [3.6, "asphalt"], [1.8, "slab"]] as const);
  return { floor, look: floor === "paved" ? toned(...d.pick(BLOCKS), 0.93) : floor === "asphalt" ? toned(d.pick([0x5a5956, 0x4f4e4d, 0x646360]), layer.asphaltWorn, 0.95) : floor === "gravel" ? toned(d.pick([0x9a968d, 0x8a867e, 0xa59b8a]), layer.gravel, 1) : toned(d.pick([0x86827a, 0x7c786f, 0x8d8a83]), layer.concreteWorn, 0.95) };
}

const plans = new WeakMap<City, Map<string, Plan>>();
export function yards(city: City, x0: number, z0: number): Plan {
  let all = plans.get(city); if (!all) plans.set(city, all = new Map()); const key = `${x0},${z0}`, had = all.get(key); if (had) return had;
  const ox = x0 - M, oz = z0 - M, who = new Uint32Array(N * N), dist = new Float32Array(N * N).fill(Infinity), root = new Int32Array(N * N).fill(-1), kind = new Uint8Array(N * N);
  // From every wall outwards, over open ground only, nearest first.
  const ranks: number[][] = [], push = (i: number, d: number) => (ranks[Math.floor(d * 4)] ??= []).push(i);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, x = ox + i + 0.5, z = oz + j + 0.5, id = city.buildingAt(x, z); kind[k] = city.kindAt(x, z); if (id) { who[k] = id; dist[k] = 0; root[k] = k; push(k, 0); } }
  for (let r = 0; r < REACH * 4; r++) for (const k of ranks[r] ?? []) {
    if (Math.floor(dist[k] * 4) !== r) continue; const i = k % N, j = (k - i) / N;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const u = i + di, v = j + dj, q = v * N + u; if ((!di && !dj) || u < 0 || v < 0 || u >= N || v >= N || (kind[q] !== LOT && kind[q] !== PARK) || dist[q] === 0) continue; const o = root[k], d = Math.max(0.5, Math.hypot(u - o % N, v - Math.floor(o / N))); if (d < dist[q] - 0.01 && d < REACH) { dist[q] = d; who[q] = who[k]; root[q] = o; push(q, d); } }
  }
  // Its line on the map is followed exactly later on: here it runs on a little, over whatever lies beside it.
  const own = who.slice(); for (let s = 0; s < 3; s++) { const was = own.slice(); for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const k = j * N + i; if (!was[k]) own[k] = was[k - 1] || was[k + 1] || was[k - N] || was[k + N] || was[k - N - 1] || was[k + N + 1] || was[k - N + 1] || was[k + N - 1]; } }
  const seen = new Map<number, [number, number, number, number, number]>(); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * N + i, id = own[k]; if (!id) continue; let b = seen.get(id); if (!b) seen.set(id, b = [i, j, i, j, 0]); b[0] = Math.min(b[0], i); b[1] = Math.min(b[1], j); b[2] = Math.max(b[2], i); b[3] = Math.max(b[3], j); if (who[k] && dist[k] > 0 && i >= M - 2 && i < N - M + 2 && j >= M - 2 && j < N - M + 2) b[4]++; }
  const houses = new Map<number, Building>(); for (const t of city.around(x0, z0, x0 + CELL, z0 + CELL, 40)) for (const q of t.buildings) houses.set(q.id, q);
  const out: Yard[] = []; for (const [id, [i0, j0, i1, j1, open]] of [...seen].sort((a, b) => a[0] - b[0])) { if (open < 3) continue; const area = outline(own, id, i0, j0, i1, j1).map(r => r.map(([u, v]): Pt => [ox + u, oz + v])); if (area.length) out.push({ id, ...floorOf(houses.get(id), id), area: area.map(r => [r]) }); }
  const at = (x: number, z: number) => { const i = Math.floor(x - ox), j = Math.floor(z - oz); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; };
  const plan: Plan = { yards: out, whose: (x, z) => { const k = at(x, z); return k < 0 ? 0 : who[k]; }, far: (x, z) => { const k = at(x, z); return k < 0 ? Infinity : dist[k]; }, wall: (x, z) => { const k = at(x, z), o = k < 0 ? -1 : root[k]; return o < 0 ? [x, z] : [ox + o % N + 0.5, oz + Math.floor(o / N) + 0.5]; } };
  all.set(key, plan); if (all.size > 6) all.delete(all.keys().next().value!); return plan;
}
/** The outer rings of all squares that have one number, evened out over two metres: a line drawn by neighbours, not by squares. */
function outline(own: Uint32Array, id: number, i0: number, j0: number, i1: number, j1: number): Pt[][] {
  const E = 4, w = i1 - i0 + 1 + 2 * E, h = j1 - j0 + 1 + 2 * E; let F = new Float32Array(w * h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const u = i + i0 - E, v = j + j0 - E; if (u >= 0 && v >= 0 && u < N && v < N && own[v * N + u] === id) F[j * w + i] = 1; }
  for (let s = 0; s < 2; s++) for (const [a, b] of [[1, w], [w, 1]]) { void b; const G = new Float32Array(F.length); for (let k = 2 * a; k < F.length - 2 * a; k++) G[k] = (F[k - 2 * a] + 4 * F[k - a] + 6 * F[k] + 4 * F[k + a] + F[k + 2 * a]) / 16; F = G; }
  // Where the field passes a half between the middles of squares; each square of four middles joins two or four of these places.
  const next = new Map<string, string>(), place = new Map<string, Pt>(), /* A little over, or nobody would have the corner where three meet: who comes first takes it. */ T = 0.4001, cross = (i: number, j: number, u: number, v: number) => { const a = F[j * w + i], b = F[v * w + u], k = `${i + u},${j + v}`; if (!place.has(k)) { const t = (T - a) / (b - a); place.set(k, [i + (u - i) * t + i0 - E + 0.5, j + (v - j) * t + j0 - E + 0.5]); } return k; };
  for (let j = 0; j + 1 < h; j++) for (let i = 0; i + 1 < w; i++) {
    const c: [number, number][] = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], on = c.map(([u, v]) => F[v * w + u] > T); const goes: string[] = [], comes: string[] = [];
    for (let e = 0; e < 4; e++) { const f = (e + 1) % 4; if (on[e] === on[f]) continue; (on[e] ? goes : comes).push(cross(...c[e], ...c[f])); }
    if (goes.length === 1) next.set(goes[0], comes[0]); else if (goes.length === 2) { next.set(goes[0], comes[0]); next.set(goes[1], comes[1]); }
  }
  const rings: Pt[][] = []; while (next.size) { const first = next.keys().next().value!; let k: string | undefined = first; const ring: Pt[] = []; while (k !== undefined && next.has(k)) { ring.push(place.get(k)!); const n: string = next.get(k)!; next.delete(k); k = n; } if (k !== first || ring.length < 8) continue;
    // Holes are other plots within this one: they are cut out by their own. Every second point is enough.
    let a = 0; for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; a += p[0] * q[1] - q[0] * p[1]; } if (Math.abs(a) < 12) continue; rings.push(thinned(ring)); }
  // The largest contains whatever holes there are.
  return rings.sort((p, q) => size(q) - size(p)).filter((r, i, l) => !l.slice(0, i).some(o => within(o, r[0])));
}
const size = (r: Pt[]) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0));
const within = (r: Pt[], [x, y]: Pt) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
/** Without the points that lie on the line of their neighbours, to six centimetres. */
function thinned(r: Pt[]): Pt[] { const out: Pt[] = []; for (let i = 0; i < r.length; i++) { const a = out[out.length - 1] ?? r[r.length - 1], p = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 5 && l > 1e-6 && Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / l < 0.06) continue; out.push(p); } return out; }

/** What stands on it: along the line where the street begins, against the walls, and in the open. `lines`: that line, from left to right as
 *  seen from the street, with the way into the yard. */
export function yardLife(b: Builder, city: City, free: (x: number, z: number, r: number) => boolean, take: (x: number, z: number, r: number) => void) {
  const x0 = b.ox, z0 = b.oz, plan = yards(city, x0, z0), here = (x: number, z: number) => x >= x0 && x < x0 + CELL && z >= z0 && z < z0 + CELL, ours = (x: number, z: number) => city.kindAt(x, z) === LOT && !city.buildingAt(x, z), y = (x: number, z: number) => city.ground(x, z) + 0.1;
  // What the houses have put there already.
  const there = b.placed.filter(p => !/^(leaf|road\.(manhole|valve|grate)|foot\.gravel|glass|in\.|sign)/.test(p.piece)).map(p => ({ x: p.x + x0, z: p.z + z0, r: p.piece.startsWith("car.") ? 2.3 : 0.6 })), empty = (x: number, z: number, r: number) => free(x, z, r) && there.every(t => Math.hypot(t.x - x, t.z - z) > t.r + r) && b.fences.every(([ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az, f = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(ax + dx * f - x, az + dz * f - z) > r; }), set = (x: number, z: number, r: number) => { there.push({ x, z, r }); take(x, z, r); };
  const level = (x: number, z: number, r: number) => { const h = city.ground(x, z); return [[r, 0], [-r, 0], [0, r], [0, -r]].every(([u, v]) => Math.abs(city.ground(x + u, z + v) - h) < 0.16 * r + 0.05); };
  const styles = new Map<number, { edge: string; tint: number; d: Dice }>(), style = (id: number, floor: Floor) => { let s = styles.get(id); if (!s) { const d = new Dice(id, 311); styles.set(id, s = { edge: d.weigh(floor === "asphalt" ? [[3, "pipe"], [2.4, "cones"], [1.6, "stone"], [1.4, "trough"], [1.6, ""]] as const : [[3, "bollard"], [1.6, "stone"], [2.6, "trough"], [1.2, "seat"], [2, ""]] as const), tint: d.pick([0xffffff, 0xe8e2d8, 0xd6d8da]), d }); } return s; }, by = new Map(plan.yards.map(q => [q.id, q]));
  // The line of the street, found by the metre: open ground on one side, pavement or road half a metre further.
  const lines: [number, number, number, number][] = [], S = 0.5; for (let j = 0; j < CELL / S; j++) for (let i = 0; i < CELL / S; i++) {
    const x = x0 + (i + 0.5) * S, z = z0 + (j + 0.5) * S; if (!ours(x, z)) continue; const id = plan.whose(x, z), q = by.get(id); if (!q || q.floor === "gravel" || plan.far(x, z) < 4) continue;
    let nx = 0, nz = 0, met = 0; for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, u = Math.cos(a), v = Math.sin(a), g = city.kindAt(x + u * 0.8, z + v * 0.8); if (g === WALK || g === ROAD) { nx += u; nz += v; met++; } else if (g === LOT && city.buildingAt(x + u * 0.8, z + v * 0.8)) met = -99; } if (met < 4 || met > 9) continue; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    const { edge, tint } = style(id, q.floor), along = Math.round((x * -nz + z * nx) * 10) / 10, turn = Math.atan2(nx, nz), pitch = edge === "trough" ? 2.05 : edge === "pipe" ? 2 : edge === "seat" ? 3.6 : edge === "cones" ? 2.4 : 1.5; if (!edge) continue;
    // Every so many metres along it, but for the way in.
    const f = ((along % pitch) + pitch) % pitch; if (f >= S) continue; const n = Math.floor(along / pitch), gate = new Dice(id, 313), of = 5 + gate.int(4), open = ((n + gate.int(9)) % of + of) % of; if (lines.some(([px, pz, mx, mz]) => Math.hypot(px - x, pz - z) < 7 && mx * nx + mz * nz < 0.3)) continue; if (open < (edge === "bollard" || edge === "stone" ? 0 : edge === "trough" ? 1 : 2)) continue;
    const r = edge === "trough" || edge === "pipe" ? 0.75 : 0.32; if (!empty(x, z, r)) continue; const d = new Dice(x, z, 317);
    if (edge === "bollard") b.put("road.bollard", x, y(x, z), z, turn); else if (edge === "stone") b.put("road.stonepost", x, y(x, z), z, turn, { tint: tint === 0xffffff ? 0xb8b2a8 : 0x9c9890 }); else if (edge === "trough") trough(b, d, x, y(x, z), z, turn, tint); else if (edge === "seat") b.put("open.seat", x, y(x, z), z, turn); else if (edge === "pipe") b.put("road.guardpipe", x, y(x, z), z, turn, { tint: d.pick([0xe8e8e4, 0xd6a81c]) }); else b.put(d.chance(0.75) ? "prop.cone" : "prop.pylon", x + d.range(-0.2, 0.2), y(x, z), z + d.range(-0.2, 0.2), d.range(0, 6));
    set(x, z, r); lines.push([x, z, nx, nz]);
  }
  // Against the walls, and in the open: a try for every nine square metres.
  for (let j = 0; j < CELL / 3; j++) for (let i = 0; i < CELL / 3; i++) {
    const d = new Dice(x0 + i, z0 + j, 319), x = x0 + (i + d.next()) * 3, z = z0 + (j + d.next()) * 3; if (!here(x, z) || !ours(x, z)) continue; const id = plan.whose(x, z), q = by.get(id), far = plan.far(x, z); if (!q || !level(x, z, 1.2)) continue;
    // Lids of pipes and drains, wherever there is ground.
    if (d.chance(0.07) && empty(x, z, 0.35)) { b.put(d.weigh([[3, "road.valve"], [1.2, "road.manhole"], [1.4, "road.grate"]] as const), x, city.ground(x, z) + 0.104, z, d.int(4) * Math.PI / 2 + Math.atan2(plan.wall(x, z)[0] - x, plan.wall(x, z)[1] - z)); continue; }
    if (q.floor === "gravel") continue; const [wx, wz] = plan.wall(x, z), l = Math.hypot(wx - x, wz - z) || 1, nx = (x - wx) / l, nz = (z - wz) / l, room = (u: number, v: number, m = 0) => { for (let a = -u; a <= u + 0.01; a += u / 3) for (let c = -v; c <= v + 0.01; c += v / 2) { const px = x + -nz * a + nx * c, pz = z + nx * a + nz * c; if (!ours(px, pz) || plan.far(px, pz) < m) return false; } return true; }, turn = Math.atan2(nx, nz);
    const { d: of } = style(id, q.floor); void of;
    if (q.floor !== "paved" && far > 1.4 && far < 7) {
      // Vans and cars of those who work there stand along the wall or with their back to it.
      const back = d.chance(0.5), car = parkedCar(d), L = car.long / 2; if (!d.chance(0.5) || !empty(x, z, 1.5) || !(back ? room(1.25, L + 0.35, 0.4) : room(L + 0.35, 1.25, 0.4)) || !level(x, z, L)) { /* something small, then */ } else { b.put(car.piece, x, y(x, z), z, (back ? turn - Math.PI / 2 : turn) + (d.chance(0.5) ? Math.PI : 0) + d.range(-0.04, 0.04), { tint: car.tint }); set(x, z, 2.4); continue; }
    }
    if (q.floor === "paved" && far > 2.6 && room(1.9, 1.9, 1) && empty(x, z, 1.9)) {
      const what = d.weigh([[2.6, "tree"], [1.6, "troughs"], [1.6, "bikes"], [1, "seats"], [1.2, ""]] as const), h = y(x, z);
      if (what === "tree" && far > 3.4 && overhead(city, x, z) === Infinity) { b.put("open.bed", x, h, z, turn, { tint: d.pick([0xffffff, 0xe8e2d8, 0xd6d8da]) }); const kind = one(d.pick(["zelkova", "camphor", "ginkgo", "cherry"]), x, z), s = d.range(0.5, 0.78), t = d.range(0, 6.28), size = { sx: s * 0.92, sy: s, sz: s * 0.92 }; b.put(`tree.${kind}`, x, h + 0.36, z, t, size); b.put(`leaf.${kind}`, x, h + 0.36, z, t, { ...size, tint: d.pick([0xe6e2d4, 0xf0eadc, 0xdcdccc]) }); const bed = d.next(); for (let k = 0; k < 4; k++) { const a = turn + (k + 0.5) * Math.PI / 2; b.put(low(d, bed), x + Math.sin(a) * 0.62, h + 0.37, z + Math.cos(a) * 0.62, d.range(0, 6.28), { s: d.range(0.6, 0.76), tint: d.pick([0xe6f0d8, 0xffffff, 0xf0ead0]) }); } }
      else if (what === "troughs") for (const s of [-1, 1]) trough(b, d, x - nz * s * 0.98, h, z + nx * s * 0.98, turn, 0xffffff);
      else if (what === "bikes") bikes(b, d, x, h, z, turn); else if (what === "seats") for (const s of [-1, 1]) b.put("open.seat", x - nz * s * 1.05, h, z + nx * s * 1.05, turn);
      if (what) set(x, z, 1.9); continue;
    }
    if (far > 0.8 && far < 2.4 && d.chance(0.3) && empty(x, z, 0.7)) {
      // Behind a house things wait to be used again.
      const what = d.weigh(q.floor === "paved" ? [[2, "bikes"], [1, "prop.pylon"], [1, "prop.trolley"]] as const : [[2, "prop.crates"], [1.4, "prop.cartons"], [1.4, "prop.bundle"], [1.2, "prop.pails"], [1, "prop.trolley"], [1, "prop.hose"], [1, "foot.blocks"], [1.2, "prop.pylon"], [1, "prop.scooter"], [1.6, "bikes"], [0.8, "prop.foams"]] as const);
      if (what === "bikes") { if (room(1.5, 0.95)) { bikes(b, d, x, y(x, z), z, turn); set(x, z, 1.6); } } else { b.put(what, x, y(x, z), z, turn + d.range(-0.25, 0.25), { tint: d.pick([0x8a4a33, 0x5b5a58, 0xb9b2a4, 0x3f5a50, 0x33507a]) }); set(x, z, 0.7); }
    }
  }
}
