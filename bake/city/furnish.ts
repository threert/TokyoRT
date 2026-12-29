// What a city puts along its kerbs, by rules and nothing else: signs where a street begins and every seventy metres, boards with the
// way to go before large crossings, rails or bollards with chains between walkers and cars, cabinets where the wires are under the
// ground, small buildings where the pavement is wide enough. The map knows next to none of these.
import { EMISSIVE, layer } from "../layers.ts";
import { look, type Builder, type Frame, type Look, type V3 } from "./build.ts";
import { CELL, Dice, WALK, type City } from "./data.ts";
import { bustle, gates, guide, kerbside, strings } from "./lively.ts";
import { openApproach } from "../../src/crosswalks.ts";
import { plaza } from "./plaza.ts";
import { guidance } from "./guidance.ts";
import { openGround } from "./open.ts";
import { yardLife } from "./yards.ts";
import { sides, zebra, type Kerb, type Side } from "./lanes.ts";
import { overhead } from "./room.ts";
import { floor } from "./street.ts";
import { strip } from "./strip.ts";
import { write, type Plane } from "./text.ts";

type Spot = { x: number; z: number; r: number };
const paved = (city: City, x: number, z: number) => city.kindAt(x, z) === WALK && !city.buildingAt(x, z);
/** Metres of pavement from a kerb to the next wall, up to six. */
function depth(city: City, k: Kerb): number { let d = 0.3; while (d < 6 && paved(city, k.x + k.ox * d, k.z + k.oz * d)) d += 0.3; return d - 0.3; }

export function furnish(b: Builder, city: City) {
  const x0 = b.ox, z0 = b.oz, here = (x: number, z: number) => x >= x0 && x < x0 + CELL && z >= z0 && z < z0 + CELL, all = sides(city, x0, z0, x0 + CELL, z0 + CELL, 60), feet = sides(city, x0, z0, x0 + CELL, z0 + CELL, 60, true), taken: Spot[] = [], fences: number[][] = [];
  for (const t of city.around(x0, z0, x0 + CELL, z0 + CELL, 60)) { for (const p of t.props) if (p.kind !== 5 && p.kind !== 15) taken.push({ x: p.x, z: p.z, r: p.kind === 0 ? 0.75 : 0.5 }); for (let i = 0; i < t.walls.length; i += 5) if (t.walls[i + 4] < 0) fences.push([...t.walls.subarray(i, i + 4)]); }
  const free = (x: number, z: number, r: number) => paved(city, x, z) && !openApproach(x, z, 4.55 + r, 0.32 + r) && !taken.some(t => Math.hypot(t.x - x, t.z - z) < t.r + r), fenced = (x: number, z: number) => fences.some(([ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1, f = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / l)); return Math.hypot(ax + dx * f - x, az + dz * f - z) < 1.3; }), take = (x: number, z: number, r: number) => taken.push({ x, z, r });
  const first = b.placed.length;
  plaza(b, city, here, take);
  guidance(b, city, here, take);
  // Small buildings first: what else there is keeps away from them.
  for (const s of all) { const p = pavilion(city, s, free); if (!p) continue; for (let u = -p.w / 2; u <= p.w / 2 + 0.01; u += p.w / 6) for (let v = 0; v <= p.d + 0.01; v += p.d / 3) take(p.x + p.tx * u - p.nx * v, p.z + p.tz * u - p.nz * v, 1); if (here(p.x, p.z)) hut(b, city, p); }
  gates(b, city, [...feet, ...all], here, free, take);
  b.trace?.tag(b.placed, first, { location: "forecourt" });
  openGround(b, city, free, take);
  const yards = b.placed.length;
  yardLife(b, city, (x, z, r) => !taken.some(t => Math.hypot(t.x - x, t.z - z) < t.r + r) && !fenced(x, z), take);
  b.trace?.tag(b.placed, yards, { location: "yard" });
  for (const s of [...feet, ...all]) if (s.busy > 0.3) strings(b, city, s, here);
  for (const s of all) {
    const { dice: d, busy, length: L } = s; if (L < 13 || busy < 0.35) continue;
    /** Puts something so many metres behind the kerb; the front to the traffic, the pavement or the road. */
    const place = (at: number, back: number, r: number, face: "traffic" | "walk" | "road" | "along", make: (x: number, y: number, z: number, turn: number, k: Kerb) => void, room = 1.2) => { const k = s.at(at); if (!k) return false; const x = k.x + k.ox * back, z = k.z + k.oz * back; if (depth(city, k) < room || !free(x, z, r) || zebra(city, k.x, k.z, 1.6) || overhead(city, x, z) < city.ground(x, z) + 4) return false; take(x, z, r); if (here(x, z)) { const [nx, nz] = face === "traffic" ? [-k.dx, -k.dz] : face === "walk" ? [k.ox, k.oz] : face === "road" ? [-k.ox, -k.oz] : [k.dx, k.dz]; make(x, floor(city, x, z), z, Math.atan2(nx, nz), k); } return true; };
    const post = (at: number, faces: [string, number][], o = {}) => { for (const e of [0, 1.2, -1.2, 2.6]) if (place(at + e, 0.42, 0.3, "traffic", (x, y, z, turn) => { b.put("road.post", x, y, z, turn); for (const [n, h] of faces) b.put(n, x, y + h, z, turn, o); }, 1)) return true; return false; };
    const main = busy >= 0.8;
    // How to go on, over the lanes, before large crossings.
    if (!s.right && busy >= 0.9 && s.to && L > 44 && s.wide > 8.5) board(b, city, s, L - 38, place);
    // Signs: where the street begins, and again on its way.
    const first = 8.5 + d.range(0, 5), two = !s.edge.oneway; let k = 0;
    if (!s.right) for (let at = first; at < L - 7; at += d.range(58, 84)) {
      const list: [number, [string, number][]][] = main ? [[3, [["sign.nostop", 3.02], ["sign.along", 2.63], ["sign.nopark", 2.24]]], [two ? 3 : 0, [["sign.noturn", 3.02], ["sign.hours", 2.6], ["sign.nopark", 2.18]]], [2, [[busy > 0.9 ? "sign.limit50" : "sign.limit40", 3.02], ["sign.nopark", 2.4]]], [1.6, [["sign.nostop", 3.02], ["sign.hours", 2.6]]], [1.3, [["sign.cycles", 3.02], ["sign.along", 2.63]]], [s.to ? 1.2 : 0, [["sign.ahead", 3.02], ["sign.hours", 2.6]]]] : [[2, [["sign.limit30", 3.02], ["sign.nopark", 2.4]]], [2, [["sign.nopark", 3.02], ["sign.hours", 2.6]]], [1, [["sign.limit30", 3.02]]], [0.7, [["sign.school", 2.95]]]];
      if (main || (k === 0 ? d.chance(0.5) : d.chance(0.25))) post(at, d.weigh(list as any) as [string, number][]); k++;
    }
    if (s.edge.oneway && !main && !s.right) { if (d.chance(0.7)) post(3.2, [["sign.oneway", 3.0], ["sign.cycleson", 2.7]]); place(L - 3.4, 0.42, 0.3, "along", (x, y, z, turn) => { b.put("road.post", x, y, z, turn); b.put("sign.noentry", x, y + 3.0, z, turn); b.put("sign.cycleson", x, y + 2.56, z, turn); }, 1); }
    if (!s.right && s.gives && !s.to && busy <= 0.55 && L > 22 && d.chance(0.7)) place(L - 2.6 - Math.min(6, s.halt ?? 0), 0.42, 0.3, "traffic", (x, y, z, turn) => b.put("road.stop", x, y, z, turn, { tint: 0xe6e6e2 }), 0.9);
    // Cabinets: only where there are no poles.
    if (main && d.chance(0.62)) for (let at = d.range(14, 34); at < L - 12; at += d.range(38, 76)) { const tint = d.pick([0xb3ae9d, 0x8d938b, 0x776a5a, 0xa7a9a5, 0x9c9886]), pair = d.chance(0.6); if (wired(city, s.at(at))) break; place(at, 0.78, 0.75, "walk", (x, y, z, turn) => b.put("road.cabinet", x, y, z, turn, { tint }), 2.9) && pair && place(at + 1.16, 0.78, 0.35, "walk", (x, y, z, turn) => b.put("road.cabinet2", x, y, z, turn, { tint }), 2.9); }
    if (busy >= 0.55 && d.chance(0.3)) place(d.range(10, Math.max(11, L - 10)), 0.42, 0.3, "traffic", (x, y, z, turn) => hydrant(b, d, x, y, z, turn), 1.2);
    if (!main && busy >= 0.55 && L > 60 && d.chance(0.25)) for (let at = 18; at < L - 18; at += 6.5) place(at, 0.4, 0.25, "road", (x, y, z, turn) => b.put("road.meter", x, y, z, turn, { tint: 0x5f6b74 }), 1.8);
    // A post may stand in a hedge; what is larger ends it.
    strip(b, city, s, here, (x, z) => paved(city, x, z) && !taken.some(t => t.r > 0.35 && Math.hypot(t.x - x, t.z - z) < t.r + (t.r > 0.6 ? 0.2 : 0.1)), fenced, take, k => depth(city, k));
    if (main || busy >= 0.5) kerbside(b, city, s, place);
    // Between walkers and cars.
    const kind = d.weigh([[main ? 4 : 1.2, "pipe"], [main ? 1.6 : 0.7, "stone"], [main ? 0.5 : 0, "rail"], [main ? 1.6 : 4, "none"]] as const); if (kind === "none") continue;
    const step = kind === "stone" ? 1.6 : 2, lo = 5.5, hi = L - 5.5, n = Math.floor((hi - lo) / step), run = 7 + d.int(8), gap = kind === "stone" ? 1 : 1 + d.int(2), piece = kind === "stone" ? "" : kind === "pipe" ? "road.guardpipe" : "road.guardrail", tint = d.pick([0xd8d8d1, 0xcfcfc6, 0xdedfda, 0x6b5a48, 0x4b5a52]), part = d.chance(0.45) && n > 24 ? [0, Math.min(n, 9 + d.int(8))] : [0, n];
    // Nobody sets up one bay alone: what is left of a run between a lamp, a crossing and a door is three of them or none.
    const off = 0.24, bay = (i: number) => { const at = lo + (i + 0.5) * step, a = s.at(at - step / 2), c = s.at(at + step / 2); return { a, c, ok: i < part[1] && i % (run + gap) < run && !!a && !!c && [a, c].every(k => depth(city, k!) > 1.7 && !zebra(city, k!.x, k!.z, 2) && free(k!.x + k!.ox * off, k!.z + k!.oz * off, 0.1) && !fenced(k!.x, k!.z)) && Math.hypot(a.x - c.x, a.z - c.z) < step * 1.25 && a.ox * c.ox + a.oz * c.oz > 0.96 }; }, bays = Array.from({ length: part[1] - part[0] + 1 }, (_, k) => bay(part[0] + k)), least = kind === "stone" ? 2 : 3;
    for (let k = 0; k < bays.length;) { let e = k; while (e < bays.length && bays[e].ok) e++; if (e > k && e - k < least) for (let q = k; q < e; q++) bays[q].ok = false; k = e + 1; }
    let last = false; for (const { a, c, ok } of bays) {
      if (!ok) { if (last && a) { const x = a.x + a.ox * off, z = a.z + a.oz * off; if (here(x, z)) { const y = floor(city, x, z), turn = Math.atan2(-a.dz, a.dx) ; if (kind === "stone") b.put("road.stonepost", x, y, z, turn); else b.put("road.guardend", x, y, z, turn, { tint: tint }); } } last = false; continue; }
      last = true; const ax = a!.x + a!.ox * off, az = a!.z + a!.oz * off, cx = c!.x + c!.ox * off, cz = c!.z + c!.oz * off, mx = (ax + cx) / 2, mz = (az + cz) / 2, l = Math.hypot(cx - ax, cz - az), turn = Math.atan2(-(cz - az), cx - ax);
      if (kind === "stone") { if (here(ax, az)) b.put("road.stonepost", ax, floor(city, ax, az), az, turn); if (here(mx, mz)) b.put("road.chain", mx, (floor(city, ax, az) + floor(city, cx, cz)) / 2, mz, turn, { sx: l / 1.6 }); } else if (here(mx, mz)) { b.put(piece, mx, floor(city, mx, mz), mz, turn, { sx: l / 2, tint }); b.fences.push([ax, az, cx, cz]); }
    }
  }
  // Last, round whatever stands there.
  for (const s of all) { if (s.length < 13 || s.busy < 0.55) continue; const m = s.at(s.length / 2); if (m && bustle(city, m.x, m.z) > (s.busy >= 0.8 ? 0.06 : 0.4)) guide(b, city, s, here, free, k => depth(city, k)); }
}
/** A hydrant's sign, and below it who paid for it. */
function hydrant(b: Builder, d: Dice, x: number, y: number, z: number, turn: number) {
  b.put("prop.hydrant", x, y, z, turn, { tint: 0xf4f4f0 }); const nx = Math.sin(turn), nz = Math.cos(turn), [name, what, mark] = d.pick([["佐久間歯科", "この先 50m", 0x2a6fb0], ["あおば整骨院", "次の角 右折", 0x2f8a55], ["北野質店", "創業 昭和23年", 0xa8322a], ["ひかり保育園", "園児募集中", 0xd0782a]] as const);
  for (const s of [1, -1]) { const p: Plane = { o: [x + nx * s * 0.0115, 0, z + nz * s * 0.0115], tx: nz * s, tz: -nx * s, nx: nx * s, nz: nz * s }, ink = look(mark, layer.paint, 0.45), dark = look(0x26282a, layer.paint, 0.5); write(b, { ...p, o: [x + nx * s * 0.0105, 0, z + nz * s * 0.0105] }, "消火栓", 0, y + 2.75, 0.36, 0.13, { font: 3, look: look(0xf4f4f0, layer.paint, 0.45), raise: 0.0025 }); write(b, p, name, 0.06, y + 1.96, 0.14, 0.68, { font: 3, look: ink, vertical: true, raise: 0.0015 }); write(b, p, what, -0.11, y + 1.96, 0.075, 0.6, { font: 3, look: dark, vertical: true, raise: 0.0015 }); write(b, p, "広告", 0, y + 1.51, 0.12, 0.05, { font: 3, look: dark, raise: 0.0015 }); }
}
/** Whether wires hang over a kerb. */
const wired = (city: City, k?: Kerb) => !k || city.around(k.x, k.z, k.x, k.z, 20).some(t => { for (let i = 0; i < t.wires.length; i += 4) if (Math.hypot((t.wires[i] + t.wires[i + 2]) / 2 - k.x, (t.wires[i + 1] + t.wires[i + 3]) / 2 - k.z) < 22) return true; return false; });

// ---- the way to go

type Station = { name: string; subway: boolean; x: number; z: number };
const known = new WeakMap<City, Station[]>(), GROUND = look(0x15489c, layer.paint, 0.4), INK = look(0xeef0ec, layer.paint, 0.4), REAR = look(0x9a9f9e, layer.metal, 0.5, 0.5);
/** A blue board on a mast: what lies ahead, to the left, to the right. The places are stations that really lie there. */
function board(b: Builder, city: City, s: Side, at: number, place: (at: number, back: number, r: number, face: "traffic", make: (x: number, y: number, z: number, turn: number, k: Kerb) => void, room?: number) => boolean) {
  let all = known.get(city); if (!all) { all = []; for (const f of city.read("facts.json") as { stations: Station[] }[]) for (const o of f.stations) if (!all.some(p => p.name === o.name)) all.push(o); known.set(city, all); }
  place(at, 0.55, 0.4, "traffic", (x, y, z, turn, k) => {
    if (overhead(city, x - k.ox * 3, z - k.oz * 3) < y + 9) return; b.put("road.mast", x, y, z, turn, { tint: 0xc9cdcb }); const used = new Set<string>(), rx = -k.dz, rz = k.dx;
    const far = (ux: number, uz: number) => { const l = all!.map(o => ({ o, dx: o.x - x, dz: o.z - z, d: Math.hypot(o.x - x, o.z - z) })).filter(q => q.d > 700 && q.d < 6500 && (q.dx * ux + q.dz * uz) / q.d > 0.86 && !used.has(q.o.name) && q.o.name.length < 6).sort((p, q) => Math.abs(p.d - 1900) - Math.abs(q.d - 1900))[0]; if (l) used.add(l.o.name); return l?.o.name; };
    const names = [far(k.dx, k.dz), far(-rx, -rz), far(rx, rz)], P: Plane = { o: [x - k.dx * 0.03, 0, z - k.dz * 0.03], tx: rx, tz: rz, nx: -k.dx, nz: -k.dz }, F: Frame = { o: P.o, x: [rx, 0, rz], y: [0, 1, 0], z: [P.nx, 0, P.nz] }, u = 3.2, v = y + 6.2, W = 3.2, H = 2.15;
    b.plate(F, u, v, W, H, -0.012, 0.018, 0.09, 0.004, REAR); b.plate(F, u, v, W - 0.02, H - 0.02, 0.016, 0.0195, 0.085, 0.001, INK); b.plate(F, u, v, W - 0.09, H - 0.09, 0.018, 0.022, 0.06, 0.001, GROUND);
    const q = (a: number, c: number): V3 => [P.o[0] + rx * (u + a) + P.nx * 0.0245, v + c, P.o[2] + rz * (u + a) + P.nz * 0.0245], bar = (a0: number, c0: number, a1: number, c1: number) => b.quad(q(a0, c0), q(a1, c0), q(a1, c1), q(a0, c1), INK), tip = (a: number, c: number, dx: number, dy: number) => { const e = 0.17, p = [q(a + dx * 0.26, c + dy * 0.26), q(a - dy * e, c + dx * e), q(a + dy * e, c - dx * e)].map(o => b.vertex(...o, P.nx, 0, P.nz, INK)); b.tri(p[0], p[1], p[2]); };
    const face = { ...P, o: [P.o[0] + P.nx * 0.0235, 0, P.o[2] + P.nz * 0.0235] as V3 }, say = (t: string | undefined, a: number, c: number, w: number, h: number) => { if (t) write(b, face, t, u + a, v + c, w, h, { font: 3, look: INK, raise: 0.0012 }); };
    bar(-0.07, -0.98, 0.07, 0.3); tip(0, 0.3, 0, 1); if (names[1]) { bar(-1.2, -0.52, -0.07, -0.4); tip(-1.2, -0.46, -1, 0); say(names[1], -0.82, -0.04, 1.3, 0.4); } if (names[2]) { bar(0.07, -0.52, 1.2, -0.4); tip(1.2, -0.46, 1, 0); say(names[2], 0.82, -0.04, 1.3, 0.4); } say(names[0], 0, 0.79, 2.4, 0.42);
  }, 1.6);
}

// ---- small buildings on the pavement

type Hut = { x: number; z: number; /** The middle of its front, along it, and out of it. */ tx: number; tz: number; nx: number; nz: number; w: number; d: number; kind: "koban" | "kiosk" | "info"; dice: Dice };
/** A place for a kiosk or a police box: beside a crossing with lights, where it leaves the pavement wide on both sides. */
function pavilion(city: City, s: Side, free: (x: number, z: number, r: number) => boolean): Hut | undefined {
  if (!(s.from || s.to) || s.busy < 0.8) return undefined; const d = new Dice(...[s.edge.pts[0], s.edge.pts[2]].map(Math.round) as [number, number], s.right ? 5 : 4); if (!d.chance(0.5)) return undefined; const w = d.range(4.2, 5.4), deep = d.range(2.3, 2.8), kind = d.weigh([[2, "koban"], [4, "kiosk"], [2, "info"]] as const);
  for (const from of s.from ? [1, 0] : [0]) for (let u = 13; u < Math.min(40, s.length - 8); u += 1.5) for (const back of [1.5, 2.1, 2.8]) {
    const k = s.at(from ? u : s.length - u); if (!k) continue; let ok = true; for (let a = -w / 2 - 0.7; a <= w / 2 + 0.71 && ok; a += (w + 1.4) / 8) for (let v = back - 0.9; v <= back + deep + 1.7 && ok; v += (deep + 2.6) / 7) ok = free(k.x + k.dx * a + k.ox * v, k.z + k.dz * a + k.oz * v, 0.25);
    if (ok && !zebra(city, k.x, k.z, w / 2 + 1.5)) return { x: k.x + k.ox * (back + deep), z: k.z + k.oz * (back + deep), tx: k.oz, tz: -k.ox, nx: k.ox, nz: k.oz, w, d: deep, kind, dice: d };
  }
  return undefined;
}
const STONE = [0x5a4f45, 0x4a4b4d, 0x6e665c, 0x3e3a37], TILES = look(0xb9b6ac, layer.tile45, 0.45), FASCIA = [0x4f5d6b, 0x59636a, 0x6a6f70, 0x3f4a45], ROOF = look(0x8d979d, layer.metal, 0.5, 0.45), POST = look(0x4c4038, layer.metal, 0.45, 0.5), INNER = look(0xd9d7cf, layer.paint, 0.6), LAMP = look(0xfff3df, EMISSIVE, 0.4, 0.8), FLOOR = look(0x8d8a84, layer.granite, 0.7), SOFFIT = look(0xb7bab8, layer.paint, 0.6), RED = look(0xff2f1e, EMISSIVE, 0.4, 0.55);
/** One storey: a base of tiles, glass between slim posts, a panelled end, and a roof of metal with a deep edge. */
function hut(b: Builder, city: City, h: Hut) {
  const { x, z, tx, tz, nx, nz, w, d, kind, dice } = h, W = w / 2, y = Math.max(...[-W, 0, W].flatMap(u => [0, -d].map(v => floor(city, x + tx * u + nx * v, z + tz * u + nz * v)))) + 0.04, o: V3 = [x, y, z], P = (u: number, v: number, e: number): V3 => [x + tx * u + nx * e, y + v, z + tz * u + nz * e], turn = Math.atan2(nx, nz), at = (u: number, e: number): [number, number] => [x + tx * u + nx * e, z + tz * u + nz * e];
  const stone = look(dice.pick(STONE), layer.granite, 0.55), fascia = look(kind === "koban" ? 0x44525c : dice.pick(FASCIA), layer.paint, 0.5), BASE = 0.72, TOP = 2.36, solid = 1.15, out = 0.34, box = (u0: number, u1: number, v0: number, v1: number, w0: number, w1: number, m: Look, more = {}) => b.slab(o, tx, tz, u0, u1, v0, v1, w0, w1, m, more);
  box(-W - 0.1, W + 0.1, -0.5, 0, -d - 0.1, 0.1, FLOOR, { bevel: 0.015 });
  // The solid end, with what a hut needs behind it.
  box(-W, -W + solid, 0, TOP, -d, 0, stone, { bevel: 0.008, skip: "d" });
  for (const v of [0.8, 1.6]) box(-W - 0.002, -W + solid + 0.002, v - 0.004, v + 0.004, -d - 0.002, 0.002, look(0x24211f, layer.paint, 0.9), { bevel: 0, skip: "" });
  // Fronts of glass: along, and at the far end.
  const L = W - (-W + solid), n = Math.max(3, Math.round(L / 1.05)), gate = kind === "kiosk" ? -1 : dice.int(n - 1);
  const side = (u0: number, u1: number, e: number, back: boolean, open: number) => { const m = Math.max(1, Math.round((u1 - u0) / (L / n))), s = back ? -1 : 1, face = back ? turn + Math.PI : turn; for (let i = 0; i < m; i++) { const a = u0 + (u1 - u0) * i / m, c = u0 + (u1 - u0) * (i + 1) / m, mid = (a + c) / 2, [px, pz] = at(mid, e - s * 0.05); if (i === open) { b.put("glass.pane", px, y + 0.04, pz, face, { sx: c - a - 0.12, sy: TOP - 0.1 }); box(a + 0.06, a + 0.1, 0.9, 1.25, e + s * 0.02 - 0.012, e + s * 0.02 + 0.012, look(0xc3c6c8, layer.metal, 0.3, 1)); } else { box(a, c, 0, BASE, e - (back ? 0 : 0.1), e + (back ? 0.1 : 0), TILES, { bevel: 0.004, skip: "d" }); box(a, c, BASE, BASE + 0.035, e - (back ? 0.02 : 0.13), e + (back ? 0.13 : 0.02), POST, { bevel: 0.004 }); b.put("glass.pane", px, y + BASE + 0.035, pz, face, { sx: c - a - 0.06, sy: TOP - BASE - 0.035 }); } } for (let i = 0; i <= m; i++) { const a = u0 + (u1 - u0) * i / m; box(a - 0.035, a + 0.035, 0, TOP, e - (back ? 0.02 : 0.1), e + (back ? 0.1 : 0.02), POST, { bevel: 0.005, skip: "dt" }); } };
  side(-W + solid, W, 0, false, gate); side(-W + solid, W, -d, true, -1);
  { const m = Math.max(2, Math.round(d / 1.05)); for (let i = 0; i < m; i++) { const e0 = -d + d * i / m, e1 = -d + d * (i + 1) / m, [px, pz] = at(W - 0.05, (e0 + e1) / 2); box(W - 0.1, W, 0, BASE, e0, e1, TILES, { bevel: 0.004, skip: "d" }); box(W - 0.13, W + 0.02, BASE, BASE + 0.035, e0, e1, POST, { bevel: 0.004 }); b.put("glass.pane", px, y + BASE + 0.035, pz, Math.atan2(tx, tz), { sx: e1 - e0 - 0.06, sy: TOP - BASE - 0.035 }); box(W - 0.1, W + 0.02, 0, TOP, e0 - 0.03, e0 + 0.03, POST, { bevel: 0.005, skip: "dt" }); } }
  // Inside: a wall of pale panels, light in the ceiling, and what is done there.
  box(-W + solid, -W + solid + 0.03, 0, TOP, -d + 0.02, -0.02, INNER, { bevel: 0, skip: "bdt" });
  { const put = (piece: string, u: number, e: number, t = 0, more = {}) => { const [px, pz] = at(u, e); b.put(piece, px, y + 0.002, pz, turn + t, more); }, from = -W + solid + 0.5; if (kind === "kiosk") { for (let u = from + 0.3; u < W - 0.7; u += 1.0) put(dice.pick(["in.gondola", "in.gondola2", "in.fridge"]), u, -d + 0.55); put("in.counter", W - 1.1, -0.75); } else if (kind === "koban") { put("in.desk", (from + W) / 2, -d / 2 - 0.2); put("in.stool", (from + W) / 2, -d / 2 + 0.7); } else { put("in.counter", (from + W) / 2, -d / 2); put("in.sofa", from + 0.6, -d + 0.6); } }
  // The roof: its edge stands out, lamps in the soffit, a low hip of sheet metal.
  const E = TOP + 0.56, R0 = -W - out, R1 = W + out, B0 = -d - out, B1 = out; box(R0, R1, TOP, E, B0, B1, fascia, { bevel: 0.012, skip: "d" }); b.quad(P(R0, TOP, B0), P(R1, TOP, B0), P(R1, TOP, B1), P(R0, TOP, B1), SOFFIT); box(R0 - 0.03, R1 + 0.03, E - 0.03, E + 0.035, B0 - 0.03, B1 + 0.03, ROOF, { bevel: 0.01 });
  { const r = d / 2 + out, m = -d / 2, up = E + 0.035 + r * 0.17, c = [P(R0, E + 0.035, B1), P(R1, E + 0.035, B1), P(R1, E + 0.035, B0), P(R0, E + 0.035, B0)], a = P(R0 + r, up, m), e = P(R1 - r, up, m); b.quad(c[0], c[1], e, a, ROOF); b.quad(c[2], c[3], a, e, ROOF); for (const [p, q, t] of [[c[1], c[2], e], [c[3], c[0], a]] as const) b.quad(p, q, t, t, ROOF); }
  for (let u = -W + 0.4; u < W; u += 0.85) for (const e of [out * 0.45, -d / 2, -d - out * 0.45]) { const c = P(u, TOP - 0.004, e), q = (a: number, f: number): V3 => [c[0] + tx * a + nx * f, c[1], c[2] + tz * a + nz * f]; b.quad(q(-0.05, -0.05), q(0.05, -0.05), q(0.05, 0.05), q(-0.05, 0.05), LAMP); }
  for (let u = R0 + 1.2; u < R1 - 0.3; u += 1.2) for (const e of [B1, B0]) box(u - 0.003, u + 0.003, TOP + 0.02, E - 0.03, e - 0.0015, e + 0.0015, look(0x20262b, layer.paint, 0.9), { bevel: 0, skip: "dt" });
  // Its name.
  const name = kind === "koban" ? "交番" : kind === "info" ? "観光案内所" : dice.pick(["売店", "KIOSK", "新聞・飲料", "COFFEE STAND"]), latin = kind === "koban" ? "KOBAN" : kind === "info" ? "TOURIST INFORMATION" : "", ink = look(0xeceae2, layer.paint, 0.4); for (const s of [1, -1]) { const p: Plane = { o: [x + nx * (s > 0 ? B1 + 0.002 : B0 - 0.002), 0, z + nz * (s > 0 ? B1 + 0.002 : B0 - 0.002)], tx: tx * s, tz: tz * s, nx: nx * s, nz: nz * s }; if (!latin) write(b, p, name, 0, y + (TOP + E) / 2, 2.2, 0.36, { font: 1, look: ink, raise: 0.02 }); else { const [l] = write(undefined, p, name, 0, 0, 1.9, 0.36, { font: 1, look: ink, into: [] }), m = Math.min(1.7, W * 2 - l - 0.5); write(b, p, name, -m / 2 - 0.08, y + (TOP + E) / 2, 1.9, 0.36, { font: 1, look: ink, raise: 0.02 }); write(b, p, latin, l / 2 + 0.08, y + (TOP + E) / 2, m, 0.17, { font: 3, look: ink, raise: 0.015 }); } }
  if (kind === "koban") { const c = P(-W + solid + 0.3, TOP - 0.16, 0.13); b.slab(c, tx, tz, -0.1, 0.1, -0.1, 0.1, -0.1, 0.1, RED, { bevel: 0.03 }); b.bar([P(-W + solid + 0.3, TOP - 0.02, 0.13), P(-W + solid + 0.3, TOP + 0.02, 0.13)], 0.03, POST); }
  b.bar([P(-W + solid - 0.05, E - 0.05, 0.06), P(-W + solid - 0.05, 0, 0.06)], 0.035, look(0x9ea3a4, layer.metal, 0.45, 0.6));
}
