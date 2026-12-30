// What stands along the streets: poles and their wires, lamps, signals, trees, rails and fences, parked cars, and the
// signs painted on the road.
import { atStair } from "../../src/plazas.ts";
import { atJunction, openApproach } from "../../src/crosswalks.ts";
import { HIRED } from "../kit/numbers.ts";
import { fractal } from "@threert/sculpt";
import { cycle, row } from "./cycles.ts";
import { MARKING, layer } from "../layers.ts";
import { EACH, treeHeight } from "../kit/trees.ts";
import { look, type Builder, type Look, type V3 } from "./build.ts";
import { CELL, Dice, GREEN, ISLAND, LOT, PARK, RAIL, ROAD, WALK, type City, type Prop } from "./data.ts";
import { missingPosts } from "./crossings.ts";
import { banner, bustle, station } from "./lively.ts";
import { overhead } from "./room.ts";
import { write, type Plane } from "./text.ts";
import { parkedCar } from "./stands.ts";
import { coat, dress } from "./posts.ts";
import { green, hedgeOf, low } from "./greens.ts";
import { aprons } from "./aprons.ts";
import { leads, span } from "./wires.ts";

/** Films of rubbish bags: white, clear, bluish. */
export const BAGS = [0xe6e8e6, 0xd2dadc, 0xbccad2, 0xdcdccb];
const CABLE = look(0x1a1b1d, layer.paint, 0.6), BLOCK = look(0x9d9a92, layer.concrete, 0.95), CAP = look(0x8b8881, layer.concrete, 0.9), IRON = look(0x55585a, layer.metal, 0.55, 0.6), SOIL = look(0x4d3e30, layer.soil, 1), STONE = look(0x8f8c85, layer.granite, 0.8);
const WHITE = look(0xdedcd4, MARKING, 0.6), YELLOW = look(0xd9a02a, MARKING, 0.6);
const raisedAt = (city: City, x: number, z: number) => { const k = city.kindAt(x, z); return k === ROAD ? city.promenades.lift(x,z) : k === WALK || k === ISLAND || k === GREEN ? 0.15 : 0.1; };
export const floor = (city: City, x: number, z: number) => city.ground(x, z) + raisedAt(city, x, z);
/** The one of 16 directions in which something reaches furthest over the road; `rot` if that already does. */
function overRoad(city: City, x: number, z: number, rot: number, reach: number): number {
  const seen = (a: number) => { let s = 0; for (let d = 0.6; d <= reach; d += 0.4) if (city.kindAt(x + Math.sin(a) * d, z + Math.cos(a) * d) === ROAD) s++; return s; };
  let best = rot, most = seen(rot) + 0.5;
  for (let k = 0; k < 16; k++) { const a = rot + k * Math.PI / 8, s = seen(a); if (s > most) { most = s; best = a; } }
  return best;
}

/** Where something that the map puts at a place can stand: beside the carriageway, or nowhere. */
function stand(city: City, x: number, z: number): [number, number] | undefined {
  if (!city.onRoad(x, z)) return [x, z];
  for (let d = 0.4; d <= 3.6; d += 0.4) for (let k = 0; k < 16; k++) { const s = Math.sin(k * Math.PI / 8), c = Math.cos(k * Math.PI / 8), at: [number, number] = [x + s * (d + 0.35), z + c * (d + 0.35)]; if (!city.onRoad(x + s * d, z + c * d) && !city.onRoad(...at) && !city.buildingAt(...at)) return at; }
  return undefined;
}

export function street(b: Builder, city: City) {
  const x0 = b.ox, z0 = b.oz, here = (x: number, z: number) => x >= x0 && x < x0 + CELL && z >= z0 && z < z0 + CELL;
  for (const t of city.around(x0, z0, x0 + CELL, z0 + CELL, 4)) {
    for (const p of t.props) if (here(p.x, p.z)) {
      const first = b.placed.length;
      prop(b, city, p);
      b.trace?.tag(b.placed, first, { street: { source: "map", kind: p.kind, x: p.x, z: p.z } });
    }
    for (let i = 0; i < t.wires.length; i += 4) { const [ax, az, bx, bz] = t.wires.subarray(i, i + 4); if (here((ax + bx) / 2, (az + bz) / 2)) { const p = stand(city, ax, az) ?? [ax, az], q = stand(city, bx, bz) ?? [bx, bz]; span(b, city, p[0], p[1], q[0], q[1]); } }
    for (let i = 0; i < t.walls.length; i += 5) { const [ax, az, bx, bz, deck] = t.walls.subarray(i, i + 5); if (deck < 0 && here((ax + bx) / 2, (az + bz) / 2)) barrier(b, city, ax, az, bx, bz, -deck); }
  }
  for (const p of missingPosts(city)) if (here(p.x, p.z)) {
    const first = b.placed.length;
    prop(b, city, p);
    b.trace?.tag(b.placed, first, { street: { source: "infill", kind: p.kind, x: p.x, z: p.z } });
  }
  // Who waits before a station.
  const station = b.placed.length;
  const { stands, posts } = aprons(city, x0, z0);
  for (const s of stands) { if (!s.taken) continue; const d = new Dice(s.x, s.z, 267), y = city.ground(s.x, s.z), turn = Math.atan2(-s.fz, s.fx) + d.range(-0.02, 0.02), dx = d.range(-0.3, 0.3), x = s.x + s.fx * dx, z = s.z + s.fz * dx; if (s.kind === "car") { const c = parkedCar(d); b.put(c.piece, x, y, z, turn, { tint: c.tint }); continue; } /* No model of a bus is good enough to stand there. */ if (s.kind === "bus") continue;
    const [piece, high] = d.weigh([[5, ["car.nv", 1.9]], [2, ["car.eclass", 1.46]], [2, ["car.eighties", 1.34]]] as const); b.put(piece, x, y, z, turn, { tint: d.weigh([[6, 0x101319], [3, 0x15202e], [1.4, 0xd9a514], [1, 0x1f5a3c], [1, 0xe9e9e6]] as const) + HIRED }); b.put("car.lamp", x - Math.cos(turn) * 0.15, y + high, z + Math.sin(turn) * 0.15, turn); }
  for (const [x, z] of posts) b.put("road.soft", x, city.ground(x, z), z, 0, {});
  b.trace?.tag(b.placed, station, { location: "station" });
  furniture(b, city);
}

/** What stands in a street. */
export function prop(b: Builder, city: City, p: Prop) {
  // Keep a full queue plus trunk and branch clearance behind every measured landing.
  if (p.kind === 4 && atJunction(p.x, p.z) || atStair(p.x, p.z, p.kind === 0 ? 4.5 : 0.41)) return;
  if (p.kind === 0 && openApproach(p.x, p.z, 4.5, 2)) return;
  /* What is tall has no place under a bridge. */ if ((p.kind === 1 || p.kind === 2 || p.kind === 4) && overhead(city, p.x, p.z) < city.ground(p.x, p.z) + (p.kind === 1 ? 12.2 : p.kind === 2 ? 8.6 : 6.6)) return;
  const { rot } = p, d = new Dice(p.x, p.z, p.kind), at = p.kind === 5 || p.kind === 15 ? [p.x, p.z] : stand(city, p.x, p.z); if (!at) return; const [x, z] = at, y = floor(city, x, z), put = (n: string, turn = rot, o = {}) => b.put(n, x, y, z, turn, o);
  if (p.kind === 0) { if (!openApproach(x, z, 4.5, 2) && overhead(city, x, z) === Infinity) tree(b, city, { ...p, x, z }, d); }
  else if (p.kind === 1) {
    // Its arms across the wires that meet there.
    let a = rot; const w = wiresAt(city, p.x, p.z); if (w) a = w;
    put("road.pole", a); dress(b, city, x, y, z, h => 0.17 - h * 0.0058, overRoad(city, x, z, a, 3), "power", new Dice(p.x, p.z, 271)); if (p.variant === 1 || d.chance(0.25)) { b.put("road.transformer", x + Math.sin(a) * 0.42, y + 7.7, z + Math.cos(a) * 0.42, a); leads(b, x, y, z, a, new Dice(p.x, p.z, 285)); }
    if (d.chance(0.7)) { const r = overRoad(city, x, z, a, 3); b.put("lamp.pole", x + Math.sin(r) * 0.165, y + 4.9, z + Math.cos(r) * 0.165, r); }
    if (d.chance(0.12)) { const r = overRoad(city, x, z, a, 2); b.put(d.pick(["road.stop", "road.limit", "road.noparking"]), x + Math.sin(r) * 0.2, y, z + Math.cos(r) * 0.2, r + (d.chance(0.5) ? 1.57 : -1.57)); }
  }
  else if (p.kind === 2) { const r = overRoad(city, x, z, rot, 4); put("road.light", r, { s: p.scale < 1 ? 0.72 : 1, tint: coat(x, z) }); { const s = p.scale < 1 ? 0.72 : 1; dress(b, city, x, y, z, h => (0.09 - h / s * 0.0053) * s, r, "steel", new Dice(p.x, p.z, 273)); } if (bustle(city, x, z) > 0.18 && new Dice(Math.floor(x / 150), Math.floor(z / 150), 185).chance(0.75) && city.kindAt(x - Math.sin(r) * 0.7, z - Math.cos(r) * 0.7) !== ROAD) banner(b, city, x, y + 3.7, z, r); }
  else if (p.kind === 3) {
    // Its back to the house behind it, or else to the road.
    const facing = () => { for (const [is, far] of [[(x: number, z: number) => city.buildingAt(x, z) > 0, 1.6], [(x: number, z: number) => city.kindAt(x, z) === ROAD, 3]] as const) for (let d = 0.6; d <= far; d += 0.3) for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; if (is(x + Math.sin(a) * d, z + Math.cos(a) * d)) return a + Math.PI; } return rot; }, turn = facing();
    put("prop.vending", turn, { tint: d.pick([0xe8e8e4, 0xc4161c, 0x1c4f9c, 0xe8e8e4, 0x2b2d2f]) }); if (d.chance(0.6)) b.put("prop.recycling", x + Math.cos(turn) * 0.76, y, z - Math.sin(turn) * 0.76, turn, { tint: d.pick([0x4c7fb0, 0xb0b4b4, 0x3f8f5f]) }); }
  else if (p.kind === 4) { const a = overRoad(city, x, z, rot, 4); put("road.signal", a - Math.PI / 2, { sx: Math.min(1.35, p.scale), tint: coat(x, z) }); if (p.scale <= 1.02) dress(b, city, x, y, z, h => 0.1 - h * 0.0039, a, "steel", new Dice(p.x, p.z, 273)); if (d.chance(0.7)) b.put("road.pedsignal", x + Math.sin(a + 1.9) * 0.9, floor(city, x + Math.sin(a + 1.9) * 0.9, z + Math.cos(a + 1.9) * 0.9), z + Math.cos(a + 1.9) * 0.9, a + 1.57); }
  else if (p.kind === 5) return; // ground.ts
  else if (p.kind === 6) { put("prop.busstop"); timetable(b, city, x, y, z, rot, d); } else if (p.kind === 7) put("prop.bench"); else if (p.kind === 8) put("road.bollard"); else if (p.kind === 9) put("prop.postbox"); else if (p.kind === 10) put("prop.phone");
  else if (p.kind === 13) { put("prop.rack"); row(b, d, x, y, z, rot, 1.15); }
  else if (p.kind === 15) { if (city.kindAt(x, z) === RAIL || city.kindAt(x, z) === PARK) return; const { piece, tint } = parkedCar(d); b.put(piece, x, city.ground(x, z) + (raisedAt(city, x, z) ? 0.1 : 0), z, rot - Math.PI / 2 + d.range(-0.03, 0.03), { tint }); }
  else if (p.kind === 16) put("prop.hydrant"); else if (p.kind === 17) put("prop.standsign", rot, { tint: d.pick([0xffffff, 0xbfd8ff]) });
}
/** What a bus stop says: its name, the line, when the next one goes. On both of its faces. */
function timetable(b: Builder, city: City, x: number, y: number, z: number, rot: number, d: Dice) {
  const place = station(city, x, z), name = place.far < 420 ? `${place.name}駅` + d.pick(["", "東口", "西口", "前"]) : d.pick(["三丁目", "公園前", "区役所前", "小学校前", "坂上", "一丁目"]), line = d.pick(["都01", "渋88", "早77", "宿51", "池86", "学03"]), to = d.pick(["新橋駅前 行", "六本木ヒルズ 行", "早大正門 行", "東京駅 行", "池袋東口 行"]), ink = look(0x1d2430, layer.paint, 0.5), white = look(0xf2f1ea, layer.paint, 0.5), blue = look(0x1c5a9e, layer.paint, 0.5), hours = Array.from({ length: 11 }, (_, i) => { let m = d.int(9), l = `${String(i + 7).padStart(2, " ")} `; for (; m < 60; m += 8 + d.int(9)) l += ` ${String(m).padStart(2, "0")}`; return l; });
  for (const s of [0, Math.PI]) {
    const c = Math.cos(rot + s), n = Math.sin(rot + s), P = (o: number): Plane => ({ o: [x + n * o, y, z + c * o], tx: c, tz: -n, nx: n, nz: c }), say = (t: string, u: number, v: number, w: number, h: number, m: Look, o = 0.0285, font = 3) => write(b, P(o), t, u, v, w, h, { font, look: m, raise: 0.001 }), strip = (v0: number, v1: number, w: number, m: Look, o: number) => { const q = (u: number, v: number): V3 => [x + n * o + c * u, y + v, z + c * o - n * u]; b.quad(q(-w, v0), q(w, v0), q(w, v1), q(-w, v1), m); };
    say(line, 0, 2.42, 0.3, 0.12, blue, 0.0285, 1); say("バスのりば", 0, 2.3, 0.26, 0.05, ink); say(name, 0, 2.19, 0.44, 0.06, white, 0.0265, 1);
    strip(1.0, 1.9, 0.198, white, 0.0288); strip(1.75, 1.88, 0.19, blue, 0.0292); say(name, 0, 1.835, 0.34, 0.06, white, 0.0294, 1); say(to, 0, 1.778, 0.3, 0.035, white, 0.0294);
    hours.forEach((l, i) => { const v = 1.705 - i * 0.056; if (i % 2 === 0) strip(v - 0.028, v + 0.028, 0.19, look(0xdde6ea, layer.paint, 0.5), 0.0292); say(l, 0, v, 0.34, 0.04, ink, 0.0294); }); say("交通状況により遅れることがあります", 0, 1.04, 0.35, 0.03, look(0xb03028, layer.paint, 0.5), 0.0294);
  }
}
function wiresAt(city: City, x: number, z: number): number | undefined {
  for (const t of city.around(x, z, x, z, 1)) for (let i = 0; i < t.wires.length; i += 4) { const w = t.wires; if (Math.hypot(w[i] - x, w[i + 1] - z) < 0.6 || Math.hypot(w[i + 2] - x, w[i + 3] - z) < 0.6) return Math.atan2(w[i + 2] - w[i], w[i + 3] - w[i + 1]); }
  return undefined;
}

/** Which tree of its kind stands at a place. */
export const one = (kind: string, x: number, z: number): string => { const k = new Dice(x, z, 241).int(EACH); return k ? `${kind}${k + 1}` : kind; };
/** No two trees of a street are equally green: one stands drier, one in more shade, one has had more of the salt from the road. */
const leafy = (x: number, z: number, tone: number): number => { const d = new Dice(x, z, 325), k = tone * d.range(0.72, 1.02), warm = d.range(-0.09, 0.13), c = (v: number) => Math.min(255, Math.max(0, Math.round(v * k))); return c(242 * (1 + warm)) << 16 | c(240) << 8 | c(222 * (1 - warm * 1.4)); };
const SPECIES = ["zelkova", "ginkgo", "camphor", "cherry", "oak"];
/** What grows at a place, and how large it is. In a street some have died: their pit is empty, or a young one stands there. */
export function grown(p: Prop, d: Dice) {
  // One kind along a street; the parks mix them.
  const block = new Dice(Math.floor(p.x / 170), Math.floor(p.z / 170), 5), park = p.variant > 1, kinds = [[3, "zelkova"], [2.2, "ginkgo"], [0.5, "mast"], [2, "camphor"], [2.6, "oak"], [0.9, "cherry"]] as const, row = block.weigh(kinds), /* One in twenty came later, after its neighbours, and from another nursery. */ late = new Dice(p.x, p.z, 333), kind = one(park ? d.pick(SPECIES) : late.chance(0.05) ? late.weigh(kinds) : row, p.x, p.z);
  const fate = park ? 1 : new Dice(p.x, p.z, 243).next(), gone = fate < 0.035, young = !gone && fate < 0.13;
  const s = young ? p.scale * d.range(0.5, 0.68) : park ? p.scale * d.range(0.94, 1.2) : Math.max(0.86, p.scale * d.range(0.82, 1.12)), wide = park || young ? s : s * d.range(0.78, 0.94), size = { sx: wide, sy: s, sz: wide }, turn = d.range(0, 6.28), tone = d.range(0.85, 1.1);
  return { kind, size, turn, gone, young, block, tint: leafy(p.x, p.z, tone) };
}
function tree(b: Builder, city: City, p: Prop, d: Dice) {
  // An empty pit has weeds in it, and a young tree is tied to posts.
  const { kind, size, turn, gone, young, block, tint } = grown(p, d), y = floor(city, p.x, p.z);
  if (!gone) b.put(`tree.${kind}`, p.x, y - 0.03, p.z, turn, size); if (!gone) b.put(`leaf.${kind}`, p.x, y - 0.03, p.z, turn, { ...size, tint });
  if (city.kindAt(p.x, p.z) === WALK) {
    // Its pit in the pavement.
    const r = 0.62, k = overRoad(city, p.x, p.z, 0, 3), tx = Math.cos(k), tz = -Math.sin(k), o: V3 = [p.x, y, p.z]; if (young) b.put("prop.stakes", p.x, y, p.z, k + d.range(-0.1, 0.1));
    // Along one street they are all kept alike: under iron, planted, or just trodden earth, heaped up round the roots.
    const kept = block.weigh([[1.3, "grate"], [2.6, "planted"], [4, "earth"]] as const), iron = kept === "grate" && !young && !gone, N = 9, sod = new Dice(p.x, p.z, 281), base = b.pos.length / 3, high = (u: number, w: number) => iron ? 0.002 : 0.006 + Math.max(0, 0.006 + 0.05 * Math.exp(-(u * u + w * w) / 0.09) + 0.045 * Math.max(-0.5, fractal((p.x + u) * 2.9, 0.4, (p.z + w) * 2.9, 3)) * Math.min(1, (r - Math.max(Math.abs(u), Math.abs(w))) / 0.12)), lift = (u: number, w: number) => floor(city, p.x + tx * u - tz * w, p.z + tz * u + tx * w);
    for (let i = 0; i <= N; i++) for (let j = 0; j <= N; j++) { const u = (i / N * 2 - 1) * r, w = (j / N * 2 - 1) * r, E = 0.03, nu = (high(u - E, w) - high(u + E, w)) / (2 * E), nw = (high(u, w - E) - high(u, w + E)) / (2 * E), l = Math.hypot(nu, 1, nw), t = 0.8 + 0.45 * fractal((p.x + u) * 1.7, 3.1, (p.z + w) * 1.7, 3); b.vertex(p.x + tx * u - tz * w, lift(u, w) + high(u, w), p.z + tz * u + tx * w, (tx * nu - tz * nw) / l, 1 / l, (tz * nu + tx * nw) / l, { ...SOIL, tint: SOIL.tint.map(c => Math.max(0, Math.min(255, c * (t + 0.15)))) as [number, number, number] }, Math.hypot(u, w) < 0.2 ? 150 : 40); }
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const q = base + i * (N + 1) + j; b.tri(q, q + 1, q + N + 2); b.tri(q, q + N + 2, q + N + 1); }
    if (iron) b.put("road.treegrate", p.x, y + 0.012, p.z, k);
    if (!gone && sod.chance(iron ? 0.5 : 0.9)) b.put(sod.pick(["leaf.litter1", "leaf.litter2"]), p.x, y + (iron ? 0.012 : 0.02), p.z, sod.range(0, 6.28), { s: sod.range(0.85, 1), tint: sod.pick([0xffffff, 0xe6d2a8, 0xd8c8b8, 0xf0dc9c]) });
    if (!iron) for (let i = sod.int(kept === "earth" ? 6 : 3); i > 0; i--) b.put(sod.weigh([[3, "leaf.weed3"], [2, "leaf.weed1"], [2, "leaf.weed2"]] as const), p.x + sod.range(-0.5, 0.5), y + 0.008, p.z + sod.range(-0.5, 0.5), sod.range(0, 6.28), { s: sod.range(0.6, 1.3), tint: sod.pick([0xffffff, 0xf0e2b0, 0xd9e6c0]) });
    // What the wind took further: along the kerb, and past it in the gutter.
    if (!gone) for (let i = 0; i < 3; i++) if (sod.chance(0.55)) { const along = sod.range(-4.5, 4.5); for (let e = 0.4; e < 2.6; e += 0.06) { const x = p.x + tx * along + Math.sin(k) * e, z = p.z + tz * along + Math.cos(k) * e; if (city.buildingAt(x, z)) break; if (city.kindAt(x, z) === ROAD) { b.put(sod.pick(["leaf.drift1", "leaf.drift2"]), x + Math.sin(k) * 0.02, city.ground(x, z) + 0.002, z + Math.cos(k) * 0.02, k, { s: sod.range(0.7, 1.05), tint: sod.pick([0xffffff, 0xe6d2a8, 0xd8c8b8, 0xf0dc9c]) }); break; } } }
    // Its stones lie as the pavement does, also where that climbs.
    for (const [u0, w0, u1, w1] of [[-r - 0.09, -r - 0.045, r + 0.09, -r - 0.045], [r + 0.09, r + 0.045, -r - 0.09, r + 0.045], [-r - 0.045, r, -r - 0.045, -r], [r + 0.045, -r, r + 0.045, r]]) b.stone([p.x + tx * u0 - tz * w0, lift(u0, w0) + 0.035, p.z + tz * u0 + tx * w0], [p.x + tx * u1 - tz * w1, lift(u1, w1) + 0.035, p.z + tz * u1 + tx * w1], 0.09, 0.14, STONE);
    { const lx = p.x + tx * 3.4, lz = p.z + tz * 3.4; if (d.chance(0.4) && city.kindAt(lx, lz) === WALK && !city.buildingAt(lx, lz)) { b.put("road.lamp", lx, floor(city, lx, lz), lz, k + Math.PI / 2, { tint: 0x2e3532 }); if (bustle(city, lx, lz) > 0.1) banner(b, city, lx, floor(city, lx, lz) + 2.35, lz, k); } }
    if (gone || (kept === "planted" && !iron && d.chance(0.85))) for (const e of [-0.33, 0.33]) if (d.chance(0.9)) b.put(low(d), p.x + tz * -e, y + 0.005, p.z + tx * e, d.range(0, 6.28), { s: d.range(0.55, 0.85), tint: green(d) });
  }
  void treeHeight;
}

/** A fence or wall from a to b; `tall` and `up` for one that is not of the survey: its height, and what it stands on. */
export function barrier(b: Builder, city: City, ax: number, az: number, bx: number, bz: number, type: number, tall?: number, up = 0) {
  const L = Math.hypot(bx - ax, bz - az);
  if (L < 0.15) return; b.fences.push([ax, az, bx, bz]);
  const tx = (bx - ax) / L, tz = (bz - az) / L, turn = Math.atan2(-tz, tx), at = (u: number) => [ax + tx * u, az + tz * u] as const;
  if (type === 5) { const n = Math.max(1, Math.round(L)); const dice = new Dice(ax, bz, 257), sort = hedgeOf(dice); for (let i = 0; i < n; i++) { const [x, z] = at((i + 0.5) * L / n); b.put(sort, x, floor(city, x, z), z, turn + (i % 2) * Math.PI, { sx: L / n * 1.08, sy: 1.7 * dice.range(0.94, 1.08), sz: 1.05 * dice.range(0.92, 1.1), tint: green(dice) }); } return; }
  if (type === 6) { const n = Math.max(1, Math.round(L / 2)), sx = L / (n * 2); for (let i = 0; i < n; i++) { const [x, z] = at((i + 0.5) * 2 * sx); b.put("road.guardpipe", x, floor(city, x, z), z, turn, { sx }); } return; }
  const h = tall ?? (type === 2 ? 1.15 : type === 4 ? 0.9 : 1.55), n = Math.max(1, Math.ceil(L / 8));
  for (let i = 0; i < n; i++) {
    // Steps with the ground every few metres.
    const u0 = i * L / n, u1 = (i + 1) * L / n, [x, z] = at((u0 + u1) / 2), y = floor(city, x, z) + up, o: V3 = [ax, y, az];
    const p = (u: number, v: number, w = 0): V3 => [ax + tx * u - tz * w, y + v, az + tz * u + tx * w];
    if (type === 2) {
      if (!up) b.beam(p(u0, -0.02), p(u1, -0.02), 0.12, 0.28, BLOCK);
      const posts = Math.max(1, Math.round((u1 - u0) / 1.8)), bars = Math.round((u1 - u0) / 0.11); for (let k = 0; k <= posts; k++) { const u = u0 + (u1 - u0) * k / posts; b.beam(p(u, 0.1), p(u, h + 0.03), 0.04, 0.04, IRON, 0.008); }
      for (const e of [0.22, h - 0.05]) b.beam(p(u0, e), p(u1, e), 0.024, 0.03, IRON, 0.007);
      for (let k = 1; k < bars; k++) { const u = u0 + (u1 - u0) * k / bars; b.bar([p(u, 0.22), p(u, h - 0.05)], 0.0065, IRON, 6); }
    } else {
      // A wall of blocks, joint by joint, under caps with a round edge.
      b.slab(o, tx, tz, u0, u1, -0.8, h, -0.056, 0.056, { ...BLOCK, cavity: 70 }, { skip: "td", bevel: 0 }); const rows = Math.max(1, Math.round((h + 0.1) / 0.2)), bh = (h + 0.1) / rows, m = Math.max(1, Math.round((u1 - u0) / 0.4)), bw = (u1 - u0) / m, dice = new Dice(ax, az, i);
      for (let r = 0; r < rows; r++) for (let k = 0; k < m; k++) { const t = dice.range(0.88, 1.08), look2: Look = { ...BLOCK, tint: BLOCK.tint.map(c => c * t) as [number, number, number] }; for (const s of [1, -1]) {
        // One block: its face, its edges broken.
        const a0 = u0 + k * bw + 0.0045, a1 = a0 + bw - 0.009, y0 = -0.1 + r * bh + 0.0045, y1 = y0 + bh - 0.009, E = 0.004, W = 0.0612 * s, V = 0.055 * s, face = (a: V3, c: V3, e: V3, g: V3, m: Look) => s > 0 ? b.quad(a, c, e, g, m) : b.quad(c, a, g, e, m), worn: Look = { ...look2, edge: 90, cavity: 60 };
        face(p(a0 + E, y0 + E, W), p(a1 - E, y0 + E, W), p(a1 - E, y1 - E, W), p(a0 + E, y1 - E, W), look2); face(p(a0, y0, V), p(a1, y0, V), p(a1 - E, y0 + E, W), p(a0 + E, y0 + E, W), worn); face(p(a0 + E, y1 - E, W), p(a1 - E, y1 - E, W), p(a1, y1, V), p(a0, y1, V), worn); face(p(a0, y0, V), p(a0 + E, y0 + E, W), p(a0 + E, y1 - E, W), p(a0, y1, V), worn); face(p(a1 - E, y0 + E, W), p(a1, y0, V), p(a1, y1, V), p(a1 - E, y1 - E, W), worn);
      } }
      const caps = Math.max(1, Math.round((u1 - u0) / 0.6)); for (let k = 0; k < caps; k++) b.beam(p(u0 + (u1 - u0) * (k + 0.004) / caps, h + 0.03), p(u0 + (u1 - u0) * (k + 0.996) / caps, h + 0.03), 0.165, 0.06, CAP, 0.016);
    }
  }
}

/** Arrows, 止まれ and speed limits, painted. `rot` is the way that the reader drives. */
/** Arrows, words and numbers painted on a road, as polygons: the ground is cut out for them, since what only lies on it
 *  would be under it in one or the other level of detail. */
export function painted(p: Prop): { white: [number, number][][][]; yellow: [number, number][][][] } {
  const dx = Math.sin(p.rot), dz = Math.cos(p.rot), white: [number, number][][][] = [], yellow: [number, number][][][] = [], plane = { o: [p.x, 0, p.z] as V3, tx: -dz, tz: dx, nx: 0, nz: 0, up: [dx, dz] as [number, number] };
  if (p.variant === 5) { write(undefined, plane, "止まれ", 0, 0, 1.7, 5.2, { font: 3, look: WHITE, vertical: true, into: white }); return { white, yellow }; }
  if (p.variant >= 20) {
    // No turning round, and from when to when.
    const line = (pts: [number, number][], w: number) => { for (let i = 0; i + 1 < pts.length; i++) { const [a, c] = [pts[i], pts[i + 1]], l = Math.hypot(c[0] - a[0], c[1] - a[1]) || 1, nx = -(c[1] - a[1]) / l * w / 2, nz = (c[0] - a[0]) / l * w / 2, e = w * 0.2 / l, A: [number, number] = [a[0] - (c[0] - a[0]) * e, a[1] - (c[1] - a[1]) * e], C: [number, number] = [c[0] + (c[0] - a[0]) * e, c[1] + (c[1] - a[1]) * e]; yellow.push([([[A[0] + nx, A[1] + nz], [C[0] + nx, C[1] + nz], [C[0] - nx, C[1] - nz], [A[0] - nx, A[1] - nz]] as [number, number][]).map(([u, v]): [number, number] => [p.x - dz * u + dx * v, p.z + dx * u + dz * v])]); } };
    line([[-0.5, 1.5], [-0.5, 3.1], ...[1, 2, 3, 4, 5].map((k): [number, number] => [-0.5 * Math.cos(k * Math.PI / 6), 3.1 + 0.75 * Math.sin(k * Math.PI / 6)]), [0.5, 3.1], [0.5, 2.6]], 0.16); line([[0.2, 2.75], [0.5, 1.9], [0.8, 2.75]], 0.16); line([[-0.75, -1.1], [0.75, 1]], 0.17); line([[0.75, -1.1], [-0.75, 1]], 0.17);
    write(undefined, plane, ["8-20", "7-19", "8-19"][p.variant - 20], 0, -2.1, 1.9, 1.25, { font: 3, look: YELLOW, fit: true, into: yellow }); return { white, yellow };
  }
  if (p.variant >= 6) { write(undefined, plane, String((p.variant - 4) * 10), 0, 0, 1.5, 4.6, { font: 3, look: YELLOW, fit: true, into: yellow }); return { white, yellow }; }
  const poly = (pts: [number, number][]) => white.push([pts.map(([u, v]): [number, number] => [p.x - dz * u + dx * v, p.z + dx * u + dz * v])]);
  // Five metres long: a driver sees them from low above the road, and drawn in their real proportions they would be specks.
  const turns = ([[1, -1], [2, 1], [3, -1], [4, 1]] as const).find(t => t[0] === p.variant)?.[1] ?? 0, ahead = p.variant === 0 || p.variant > 2, y = ahead ? -1.5 : 0.45;
  poly([[-0.085, -2.5], [0.085, -2.5], [0.085, ahead ? 0.75 : y + 0.35], [-0.085, ahead ? 0.75 : y + 0.35]]); if (ahead) poly([[-0.4, 0.7], [0.4, 0.7], [0, 2.6]]);
  if (turns) { poly([[-turns * 0.085, y - 0.1], [turns * 0.5, y + 0.62], [turns * 0.5, y + 1.14], [-turns * 0.085, y + 0.42]]); poly([[turns * 0.46, y + 0.02], [turns * 0.46, y + 1.78], [turns * 1.06, y + 1.12]]); }
  return { white, yellow };
}

/** Rails along the kerbs of wide roads, posts at corners, bicycles, cones: what no survey lists. */
function furniture(b: Builder, city: City) {
  const d = new Dice(b.ox, b.oz, 77), much = bustle(city, b.ox + CELL / 2, b.oz + CELL / 2), doors = b.placed.filter(p => /^(door\.|shop\.shutter|stair\.)/.test(p.piece)).map(p => [p.x + b.ox, p.z + b.oz]), glass = b.placed.filter(p => /^(shop\.pane|win\.|glass\.)/.test(p.piece) && p.y - city.ground(p.x + b.ox, p.z + b.oz) < 1.9).map(p => [p.x + b.ox, p.z + b.oz]), stood = b.placed.filter(p => /^(prop|open|foot|in|shop\.case|road\.(post|pole|light|lamp|signal|cabinet)|tree|car)/.test(p.piece) && Math.abs(p.y - city.ground(p.x + b.ox, p.z + b.oz)) < 0.4).map(p => [p.x + b.ox, p.z + b.oz]);
  // A street can have shops on one side and housing or a service wall
  // opposite. Use the nearby openings on this block for loose items.
  const anchors = (pattern: RegExp) => b.placed.filter(p => pattern.test(p.piece))
    .map(p => [p.x+b.ox, p.z+b.oz, p.y, Math.sin(p.turn), Math.cos(p.turn)]);
  const trade = anchors(/^shop\.(pane|shutter|case)/), back = anchors(/^door\.service|^shop\.shutter/);
  const homes = anchors(/^door\.steel|^foot\.gatepost|^foot\.mat/);
  const near2 = (list: number[][], x: number, z: number, r: number) => list.some(q => (q[0] - x) ** 2 + (q[1] - z) ** 2 < r * r);
  for (let i = 0; i < 60 + Math.round(130 * much); i++) {
    const x = b.ox + d.range(0, CELL), z = b.oz + d.range(0, CELL);
    if (city.buildingAt(x, z) || city.kindAt(x, z) === RAIL) continue;
    const kind = city.kindAt(x, z), y = floor(city, x, z);
    let near = false, a = 0; for (let k = 0; k < 8 && !near; k++) { a = k * Math.PI / 4; if (city.buildingAt(x + Math.sin(a) * 1.0, z + Math.cos(a) * 1.0)) near = true; }
    if (!near || kind === ROAD || near2(doors, x, z, 1.25) || near2(stood, x, z, 0.75)) continue;
    // Straight before the wall: its own angle, not one of eight.
    { let g = [0, 0]; for (let k = 0; k < 24; k++) { const f = k * Math.PI / 12; if (city.buildingAt(x + Math.sin(f) * 1.25, z + Math.cos(f) * 1.25)) g = [g[0] + Math.sin(f), g[1] + Math.cos(f)]; } if (Math.hypot(g[0], g[1]) > 0.5) a = Math.atan2(g[0], g[1]); }
    const open = near2(glass, x, z, 1.5), turn = a + Math.PI;
    const belongs = (points: number[][], reach: number) => points.some(([u,v,h,nx,nz]) =>
      Math.abs(h-y) < 0.75 && (u-x)**2+(v-z)**2 <= reach**2 &&
      (x-u)*nx + (z-v)*nz > -0.15 && nx*Math.sin(turn)+nz*Math.cos(turn) > 0.65);
    const shop = belongs(trade,4.5), service = belongs(back,3.8), home = belongs(homes,4.8);
    if (!shop && !service && !home) continue;
    const delivery = service && !open, display = home || (shop && open);
    const item = d.weigh([
      [home ? 3.4 : 1.6, "prop.bicycle"], [delivery ? 1 : 0, "prop.cone"],
      [delivery && shop ? 1 + much : 0, "prop.crates"], [delivery ? 1 : 0, "prop.bags"],
      [display ? 1.4 : 0, "prop.pot"], [display ? 1 : 0, "prop.planter"],
      [delivery && shop ? 0.7 + much : 0, "prop.cartons"], [delivery ? much * 1.4 : 0, "prop.scooter"],
      [!open && shop ? 0.35 + much * 2.4 : 0, "prop.vending"],
    ] as const);
    if (kind === WALK && item === "prop.bags" && (much < 0.3 || d.chance(0.6))) continue; stood.push([x, z]);
    const begin = b.placed.length;
    if (item === "prop.vending") {
      // Two or three side by side, their backs to the wall, and a bin for the cans.
      let e = 0; while (e < 1.1 && !city.buildingAt(x + Math.sin(a) * (e + 0.42), z + Math.cos(a) * (e + 0.42))) e += 0.05; const X = x + Math.sin(a) * (e - 0.02), Z = z + Math.cos(a) * (e - 0.02), n = 1 + d.int(3); let last = -1;
      for (let k = 0; k < n; k++) { const px = X + Math.cos(turn) * k * 1.04, pz = Z - Math.sin(turn) * k * 1.04, back = [px + Math.sin(a) * 0.6, pz + Math.cos(a) * 0.6] as const; if (city.buildingAt(px, pz) || !city.buildingAt(...back) || city.kindAt(px - Math.sin(a) * 0.8, pz - Math.cos(a) * 0.8) === ROAD || near2(doors, px, pz, 1.2) || near2(glass, px, pz, 1.1) || (k && near2(stood, px, pz, 0.7))) break; b.put("prop.vending", px, floor(city, px, pz), pz, turn, { tint: d.pick([0xe8e8e4, 0xc4161c, 0x1c4f9c, 0xe8e8e4, 0x2b2d2f, 0x2f7d55]) }); stood.push([px, pz]); last = k; }
      if (last >= 0 && d.chance(0.7)) { const px = X + Math.cos(turn) * (last * 1.04 + 0.76), pz = Z - Math.sin(turn) * (last * 1.04 + 0.76); if (!city.buildingAt(px, pz) && !near2(doors, px, pz, 0.9)) b.put("prop.recycling", px, floor(city, px, pz), pz, turn, { tint: d.pick([0x4c7fb0, 0xb0b4b4, 0x3f8f5f]) }); }
      b.trace?.tag(b.placed, begin, { activity: { shop, service, home, open, selected: item } });
      continue;
    }
    if (item === "prop.bicycle") {
      // Against the wall, or a few of them across the way.
      const g = d.chance(0.45), ok = (px: number, pz: number) => !city.buildingAt(px, pz) && city.kindAt(px, pz) === kind && !near2(doors, px, pz, 1.1); if (g) cycle(b, d, x + Math.sin(a) * 0.35, y, z + Math.cos(a) * 0.35, turn + (d.chance(0.5) ? Math.PI : 0)); else row(b, d, x, y, z, turn, d.range(0.3, 1.3), ok); for (const u of [-0.9, 0, 0.9]) stood.push([x + Math.cos(turn) * u, z - Math.sin(turn) * u]);
      b.trace?.tag(b.placed, begin, { activity: { shop, service, home, open, selected: item } });
      continue;
    }
    const n = item === "prop.scooter" ? 1 + d.int(3) : item === "prop.pot" ? 1 + d.int(3) : item === "prop.bags" || item === "prop.cartons" ? 1 + d.int(1 + Math.round(much * 3)) : 1, gap = item === "prop.scooter" ? 0.85 : item === "prop.cartons" ? 0.62 : 0.52;
    for (let k = 0; k < n; k++) { const u = k * gap, px = x + Math.cos(turn) * u, pz = z - Math.sin(turn) * u; if (city.buildingAt(px, pz) || city.kindAt(px, pz) !== kind || (k && near2(doors, px, pz, 1.1))) break; b.put(item, px, y, pz, turn + (item === "prop.scooter" ? 1.57 : 0) + d.range(-0.15, 0.15), { tint: d.pick(item === "prop.bags" ? BAGS : [0xb8bcbe, 0x1f2224, 0x7a1f22, 0x274a7a, 0x8a4a33]) }); stood.push([px, pz]); if (item === "prop.pot" && d.chance(0.8)) b.put("leaf.mound1", px, y + 0.27, pz, turn + k, { s: d.range(0.44, 0.62), tint: d.pick([0xffffff, 0xe6ecd0, 0xf4e8d8]) }); if (item === "prop.planter") b.put("leaf.shrub", px, y + 0.33, pz, turn, { sx: 0.75, sy: 0.7, sz: 0.62, tint: 0xf2f5e6 }); }
    b.trace?.tag(b.placed, begin, { activity: { shop, service, home, open, selected: item } });
  }
  void LOT; void ({} as Look);
}
