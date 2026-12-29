// What makes a quarter look lived in, by how much trade there is: a gate where a lane of shops leaves a wide street, bulbs or pennants
// over it, banners on its lamps, hedges in troughs, bicycles and maps along the kerb, the yellow line that blind people follow.
import { arcades } from "../../src/survey/plazas.ts";
import { row } from "./cycles.ts";
import { EMISSIVE, layer } from "../layers.ts";
import { rail } from "@threert/sculpt";
import { look, type Builder, type Look, type V3 } from "./build.ts";
import { Dice, WALK, type City } from "./data.ts";
import { pieces, zebra, type Kerb, type Side } from "./lanes.ts";
import { overhead } from "./room.ts";
import { board } from "./signs.ts";
import { floor } from "./street.ts";
import { paper, pasted } from "./posts.ts";
import { write, type Plane } from "./text.ts";
import { green, hedgeOf, low } from "./greens.ts";

type Free = (x: number, z: number, r: number) => boolean; type Here = (x: number, z: number) => boolean;
const STEEL = look(0x6f7679, layer.metal, 0.45, 0.6), CABLE = look(0x1a1b1d, layer.paint, 0.6), BULB = look(0xffd9a0, EMISSIVE, 0.4, 0.95), INK = look(0xf6f3ea, layer.paint, 0.45), DARK = look(0x24272a, layer.paint, 0.5);
const crowds = new WeakMap<City, Map<number, number>>();
/** How much trade there is round a place, 0 to 1: the boards that the survey has within fifty metres. */
export function bustle(city: City, x: number, z: number): number {
  const S = 12, i = Math.floor(x / S), j = Math.floor(z / S), key = i * 1e6 + j; let m = crowds.get(city); if (!m) crowds.set(city, m = new Map()); const had = m.get(key); if (had !== undefined) return had; if (m.size > 100000) m.clear();
  const cx = (i + 0.5) * S, cz = (j + 0.5) * S, R = 50; let n = 0; for (const t of city.around(cx - R, cz - R, cx + R, cz + R)) for (const s of t.signs) if (Math.abs(s.x - cx) < R && Math.abs(s.z - cz) < R) n++; const v = Math.min(1, n / 40); m.set(key, v); return v;
}
type Station = { name: string; x: number; z: number };
const stations = new WeakMap<City, Station[]>();
/** The nearest station, and how far it is. */
export function station(city: City, x: number, z: number): { name: string; far: number } {
  let all = stations.get(city); if (!all) stations.set(city, all = (city.read("facts.json") as { stations: Station[] }[]).flatMap(f => f.stations)); let best = "東京", far = Infinity; for (const s of all) { const d = Math.hypot(s.x - x, s.z - z); if (d < far) { far = d; best = s.name; } } return { name: best, far };
}
/** What a street is called: as in the map, or as such streets are called. */
export function called(city: City, s: Side): string {
  const own = (s.edge as { name?: string }).name; if (own && own.length < 11) return own; const d = new Dice(Math.round(s.edge.pts[0] / 90), Math.round(s.edge.pts[2] / 90), 171); return station(city, s.edge.pts[0], s.edge.pts[2]).name.slice(0, 4) + d.pick(["中央通り", "一番街", "仲通り", "すずらん通り", "さくら通り", "ふれあい通り", "銀座", "本通り"]);
}
/** The other side of the carriageway, seen from a kerb. */
function across(city: City, k: Kerb, most: number): { x: number; z: number; w: number } | undefined { let d = 0.5; if (!city.onRoad(k.x - k.ox * 1.2, k.z - k.oz * 1.2)) { while (d < most + 1.5 && !city.buildingAt(k.x - k.ox * d, k.z - k.oz * d)) d += 0.2; d -= 1.1; return d < most && d > 2.4 ? { x: k.x - k.ox * d, z: k.z - k.oz * d, w: d } : undefined; } while (d < most && city.onRoad(k.x - k.ox * d, k.z - k.oz * d)) d += 0.2; return d < most && d > 2.4 ? { x: k.x - k.ox * d, z: k.z - k.oz * d, w: d } : undefined; }
const tone = (d: Dice) => d.pick([[0xa81f1a, 0xffffff], [0x163c78, 0xffffff], [0xf2efe8, 0x1c1e20], [0x1f5c3e, 0xffffff], [0x1c1e22, 0xe9c46a], [0xf2efe8, 0xa81f1a], [0x54204a, 0xffffff]] as [number, number][]);

/** Gates over the mouths of the lanes where the shops are. */
export function gates(b: Builder, city: City, all: Side[], here: Here, free: Free, take: (x: number, z: number, r: number) => void) {
  const built: [number, number][] = arcades.map(a =>
    [(a.left[0] + a.right[0]) / 2, (a.left[1] + a.right[1]) / 2]);
  for (const s of all) for (const end of [true, false]) {
    if (s.right || !(end ? s.gives : s.opens && s.edge.oneway) || s.length < 16 || s.busy > 0.7) continue; const name = called(city, s), d = new Dice(Math.round(s.edge.pts[0]), Math.round(s.edge.pts[2]), 173, Math.round(s.length), end ? 0 : 1), market = /街|横丁|商店|銀座|センター/.test(name); if (!d.chance(market ? 0.95 : 0.45)) continue;
    for (let u = 5; u < Math.min(34, s.length - 4); u += 1) {
      const k0 = s.at(end ? s.length - u : u), n = s.at(end ? s.length - u - 3 : u + 3); if (!k0 || !n) continue; const k: Kerb = end ? k0 : { ...k0, dx: -k0.dx, dz: -k0.dz }; const o = across(city, k, 10), p = across(city, n, 10); if (!o || !p || Math.abs(o.w - p.w) > 0.5 || bustle(city, k.x, k.z) < (market ? 0.35 : 0.5)) continue;
      const E = 0.42, A = [k.x + k.ox * E, k.z + k.oz * E], B = [o.x - k.ox * E, o.z - k.oz * E]; if (![A, B].every(([x, z]) => free(x, z, 0.35)) || built.some(q => Math.hypot(q[0] - k.x, q[1] - k.z) < 40) || zebra(city, k.x, k.z, 1.2) || overhead(city, (A[0] + B[0]) / 2, (A[1] + B[1]) / 2) < Infinity) continue;
      built.push([k.x, k.z]); for (const [x, z] of [A, B]) take(x, z, 0.5); if (here(k.x, k.z)) gate(b, city, A, B, k, name, d); break;
    }
  }
}
function gate(b: Builder, city: City, A: number[], B: number[], k: Kerb, name: string, d: Dice) {
  // Seen from the wide street: its normal is the way the lane runs out.
  const nx = k.dx, nz = k.dz, tx = nz, tz = -nx, C = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2], W = Math.hypot(A[0] - B[0], A[1] - B[1]) / 2, y = Math.max(floor(city, A[0], A[1]), floor(city, B[0], B[1])), P = (u: number, v: number, w = 0): V3 => [C[0] + tx * u + nx * w, y + v, C[1] + tz * u + nz * w], o: V3 = [C[0], y, C[1]], kind = d.int(3), [ground, ink] = tone(d), body = look(d.pick([0xb8bdbf, 0x3a4044, 0x6a5038, 0x2f5a4a, 0x8a2b26, 0xe4e2da]), layer.paint, 0.45), stone = look(d.pick([0x8f8a83, 0xb7ada0, 0x6f625a]), layer.granite, 0.6), font = /^[\x00-\x7f]+$/.test(name) ? 3 : d.pick([1, 2, 5, 0]), H = 5.1, long = Math.min(W * 2 - 0.7, Math.max(2.6, [...name].length * 0.72)), tall = Math.min(0.98, long / Math.max(3, [...name].length) * 1.35);
  for (const s of [-1, 1]) {
    // Each side of a shaft that is flat gathers paper: what the shops' union asks for, and what nobody asked for.
    if (kind === 1) { const q = new Dice(Math.round(C[0] * 4 + s), Math.round(C[1] * 4), 323); for (const [ax, az, bx, bz] of [[tx, tz, nx, nz], [-tx, -tz, -nx, -nz], [nx, nz, -tx, -tz], [-nx, -nz, tx, tz]]) { const p: Plane = { o: [C[0] + tx * s * W + bx * 0.22, y, C[1] + tz * s * W + bz * 0.22], tx: ax, tz: az, nx: bx, nz: bz }; for (const e of [-0.17, 0.17]) for (const v of [0.86, 1.42, 1.62, 2.82]) b.slab([p.o[0] + ax * e, y + v, p.o[2] + az * e], ax, az, -0.009, 0.009, -0.009, 0.009, 0, 0.007, STEEL, { bevel: 0.003 }); if (q.chance(0.5)) paper(b, p, q.range(-0.04, 0.04), q.range(1.75, 1.95), 0.21, 0.297, q.pick(["notices", "covers"] as const), q, q.range(-0.02, 0.02), 0.002); pasted(b, p, -0.19, 0.19, 1.0, 2.2, q.int(6), q); } }
    // Feet of stone, shafts, and a lantern on each.
    const u = s * W, e = kind === 1 ? 0.3 : 0.2; b.slab(o, tx, tz, u - e, u + e, -0.4, 0.7, -e, e, stone, { bevel: 0.02, skip: "d" }); b.slab(o, tx, tz, u - e - 0.04, u + e + 0.04, 0.7, 0.78, -e - 0.04, e + 0.04, stone, { bevel: 0.015 });
    if (kind === 1) { b.slab(o, tx, tz, u - 0.22, u + 0.22, 0.78, H + 1.0, -0.22, 0.22, body, { bevel: 0.03, skip: "d" }); for (const v of [1.5, 2.9, 4.3]) b.slab(o, tx, tz, u - 0.235, u + 0.235, v, v + 0.05, -0.235, 0.235, STEEL, { bevel: 0.006 }); }
    else { for (const w of [-0.1, 0.1]) b.bar([P(u, 0.78, w), P(u, H + 0.9, w)], 0.055, body, 12); for (let v = 1.3; v < H + 0.6; v += 0.62) b.bar([P(u, v, -0.1), P(u, v + 0.31, 0.1), P(u, v + 0.62, -0.1)], 0.014, body, 5); }
    const top = kind === 1 ? H + 1.0 : H + 0.9; b.slab(o, tx, tz, u - 0.17, u + 0.17, top, top + 0.05, -0.17, 0.17, STEEL, { bevel: 0.01 }); b.slab(o, tx, tz, u - 0.12, u + 0.12, top + 0.05, top + 0.39, -0.12, 0.12, BULB, { bevel: 0.03 }); b.slab(o, tx, tz, u - 0.17, u + 0.17, top + 0.39, top + 0.47, -0.17, 0.17, STEEL, { bevel: 0.03 });
  }
  // The arch: two bows with struts between them, or a beam.
  const rise = kind === 0 ? 0.95 : kind === 2 ? 0.55 : 0, bow = (v: number, w: number) => { const l: V3[] = []; for (let i = 0; i <= 18; i++) { const f = i / 9 - 1; l.push(P(f * W, v + rise * (1 - f * f), w)); } return l; };
  if (kind === 1) { b.slab(o, tx, tz, -W, W, H, H + 0.22, -0.16, 0.16, body, { bevel: 0.02 }); b.slab(o, tx, tz, -W, W, H + 0.84, H + 0.96, -0.12, 0.12, body, { bevel: 0.02 }); }
  else { for (const w of [-0.1, 0.1]) { b.bar(bow(H, w), 0.04, body, 9); b.bar(bow(H + 0.72, w), 0.04, body, 9); } const m = Math.round(W * 2 / 0.7); for (let i = 1; i < m; i++) { const f = i / m * 2 - 1, v = H + rise * (1 - f * f); b.bar([P(f * W, v, 0), P(f * W, v + 0.72, 0)], 0.016, body, 6); if (i < m - 1) { const g = (i + 1) / m * 2 - 1, q = H + rise * (1 - g * g); b.bar([P(f * W, v, 0), P(g * W, q + 0.72, 0)], 0.012, body, 5); } } }
  // Its name, on both sides, and bulbs along the lower edge.
  const v = kind === 1 ? H + 0.53 : H + 0.4 + rise * 0.86; for (const s of [1, -1]) { const p: Plane = { o: [C[0] + nx * s * (kind === 1 ? 0.13 : 0.12), 0, C[1] + nz * s * (kind === 1 ? 0.13 : 0.12)], tx: tx * s, tz: tz * s, nx: nx * s, nz: nz * s }; board(b, p, 0, y + v, long, kind === 1 ? Math.min(0.6, tall) : tall, 0.1, name, [ground, ink], font, false, kind === 0 ? "pill" : "box"); }
  for (let u = -W + 0.3; u < W - 0.2; u += 0.42) { const f = u / W, q = H + rise * (1 - f * f) - 0.07; b.slab([...P(u, q)] as V3, tx, tz, -0.03, 0.03, -0.04, 0.03, -0.03, 0.03, BULB, { bevel: 0 }); }
}

/** Bulbs or pennants from house to house over a lane. */
export function strings(b: Builder, city: City, s: Side, here: Here) {
  if (s.right || s.busy > 0.7 || s.length < 24) return; const d = new Dice(Math.round(s.edge.pts[0]), Math.round(s.edge.pts[2]), 177), kind = d.weigh([[4, "bulbs"], [2, "flags"], [4, ""]] as const); if (!kind) return; const hues = [0xc8302a, 0xe8b020, 0xf2efe8, 0x1f4f97, 0x2f8050], low = 5.4 + d.range(0, 0.7);
  for (let at = 12 + d.range(0, 6); at < s.length - 10; at += kind === "bulbs" ? 9 : 12) {
    const k = s.at(at); if (!k || bustle(city, k.x, k.z) < 0.45) continue; const o = across(city, k, 9.5); if (!o || !here(k.x, k.z)) continue; const reach = (x: number, z: number, q: number) => { for (let r = 0.2; r < 6; r += 0.2) if (city.buildingAt(x + k.ox * q * r, z + k.oz * q * r)) return city.topAt(x + k.ox * q * r, z + k.oz * q * r) > city.ground(x, z) + low + 1 ? r - 0.1 : -1; return -1; }, a = reach(k.x, k.z, 1), c = reach(o.x, o.z, -1); if (a < 0 || c < 0) continue;
    const A: V3 = [k.x + k.ox * a, floor(city, k.x, k.z) + low, k.z + k.oz * a], C: V3 = [o.x - k.ox * c, floor(city, o.x, o.z) + low, o.z - k.oz * c], L = Math.hypot(A[0] - C[0], A[2] - C[2]), sag = L * 0.035, pts: V3[] = [], n = Math.round(L / 0.5), tx = (C[0] - A[0]) / L, tz = (C[2] - A[2]) / L; if (overhead(city, (A[0] + C[0]) / 2, (A[2] + C[2]) / 2) < Infinity) continue;
    for (let i = 0; i <= n; i++) { const f = i / n; pts.push([A[0] + (C[0] - A[0]) * f, A[1] + (C[1] - A[1]) * f - 4 * sag * f * (1 - f), A[2] + (C[2] - A[2]) * f]); } b.wire(pts, 0.009, CABLE, 4);
    for (let i = 1; i < n; i++) { const p = pts[i]; if (kind === "bulbs") { b.slab(p, tx, tz, -0.012, 0.012, -0.05, 0, -0.012, 0.012, DARK, { bevel: 0 }); b.slab(p, tx, tz, -0.032, 0.032, -0.13, -0.05, -0.032, 0.032, BULB, { bevel: 0.012 }); } else { const m = look(hues[i % 5], layer.plaster, 0.9), q = (u: number, v: number): V3 => [p[0] + tx * u, p[1] + v, p[2] + tz * u]; for (const w of [1, -1]) { const v = [q(-0.14, -0.01), q(0.14, -0.01), q(0, -0.36)].map(e => b.vertex(...e, -tz * w, 0, tx * w, m)); if (w > 0) b.tri(v[0], v[2], v[1]); else b.tri(v[0], v[1], v[2]); } } }
  }
}

/** A cloth on a lamp: who its street is. `over`: the way to the road. */
export function banner(b: Builder, city: City, x: number, y: number, z: number, over: number) {
  const d = new Dice(Math.floor(x / 150), Math.floor(z / 150), 179), [ground, ink] = tone(d), t = over + Math.PI / 2, tx = Math.cos(t), tz = -Math.sin(t), say = d.pick([station(city, x, z).name.slice(0, 5), "ようこそ", "冬の感謝祭", "歳末大売出し", station(city, x, z).name.slice(0, 5)]), m = look(ink, layer.plaster, 0.9); b.put("lamp.banner", x, y, z, t, { tint: ground });
  for (const s of [1, -1]) write(b, { o: [x + tx * 0.37 + -tz * s * 0.026, 0, z + tz * 0.37 + tx * s * 0.026], tx: tx * s, tz: tz * s, nx: -tz * s, nz: tx * s }, say, 0, y + 0.76, 0.36, 1.2, { font: 1, look: m, vertical: true, raise: 0.002 });
}

type Place = (at: number, back: number, r: number, face: "traffic" | "walk" | "road" | "along", make: (x: number, y: number, z: number, turn: number, k: Kerb) => void, room?: number) => boolean;
const PAINTS = [0xb8bcbe, 0x1f2224, 0x7a1f22, 0x274a7a, 0xd8d2c0, 0x46504a];
/** Along the kerb of a wide street where many people walk: green in troughs, bicycles, benches, maps. */
export function kerbside(b: Builder, city: City, s: Side, place: Place) {
  const mid = s.at(s.length / 2), much = mid ? bustle(city, mid.x, mid.z) : 0; if (much < (s.busy >= 0.8 ? 0.12 : 0.35)) return; const d = new Dice(Math.round(s.edge.pts[0]), Math.round(s.edge.pts[2]), s.right ? 181 : 183, Math.round(s.length)), stone = d.pick([0xffffff, 0xd8d2c8, 0x9a968f, 0x6d665f]);
  for (let at = 9 + d.range(0, 7); at < s.length - 9;) {
    const what = d.weigh([[3.4, "green"], [2.4, "bikes"], [0.7, "map"], [1, "bench"], [0.5, "clock"], [1.6, ""]] as const);
    if (what === "green") { const n = 2 + d.int(4); for (let i = 0; i < n; i++) place(at + i * 1.94, 0.66, 0.86, "walk", (x, y, z, turn) => { trough(b, d, x, y, z, turn, stone); }, 2.7); at += n * 1.94 + d.range(3, 12); }
    else if (what === "bikes") { const n = 1 + d.int(3); for (let i = 0; i < n; i++) place(at + i * 2.6, 1.22, 1.0, "walk", (x, y, z, turn) => bikes(b, d, x, y, z, turn), 3.3); at += n * 2.6 + d.range(6, 16); }
    else if (what === "map") { place(at, 0.8, 0.85, "walk", (x, y, z, turn) => chart(b, city, x, y, z, turn), 2.6); at += d.range(12, 26); }
    else if (what === "bench") { place(at, 0.75, 0.9, "walk", (x, y, z, turn) => b.put("prop.bench", x, y, z, turn), 2.7); at += d.range(4, 14); }
    else if (what === "clock") { place(at, 0.7, 0.45, "walk", (x, y, z, turn) => b.put("open.clock", x, y, z, turn), 2.7); at += d.range(20, 40); }
    else at += d.range(6, 16);
  }
}
/** A trough with a hedge in it. */
export function trough(b: Builder, d: Dice, x: number, y: number, z: number, turn: number, tint: number) {
  b.put("open.trough", x, y, z, turn, { tint }); const c = Math.cos(turn), s = Math.sin(turn), h = d.range(0.62, 0.86); const sort = hedgeOf(d); for (const u of [-0.42, 0.42]) b.put(sort, x + c * u, y + 0.4, z - s * u, turn + (u > 0 ? Math.PI : 0), { sx: 0.84, sy: h, sz: 0.74, tint: d.pick([0xdfe8d0, 0xffffff, 0xe8f0dc]) });
}
export function bikes(b: Builder, d: Dice, x: number, y: number, z: number, turn: number) { if (d.chance(0.8)) b.put("prop.rack", x, y, z, turn); row(b, d, x, y, z, turn, d.range(0.9, 1.24)); }
/** The map of the quarter, as it is: its streets, and where one stands. */
export function chart(b: Builder, city: City, x: number, y: number, z: number, turn: number) {
  b.put("open.map", x, y, z, turn); const nx = Math.sin(turn), nz = Math.cos(turn), tx = nz, tz = -nx, R = 270, W = 0.57, V = 0.53, v0 = 1.27, G = (u: number, v: number, w: number): V3 => [x + tx * u + nx * w, y + v, z + tz * u + nz * w], ROAD = [look(0xffffff, layer.paint, 0.5), look(0xf3cf6a, layer.paint, 0.5)], RED = look(0xd3261c, layer.paint, 0.5);
  // North is up. Each piece of a street is a bar, the wide ones over the others.
  const k = W / R, clip = (a: number[], c: number[]): number[][] | undefined => { let t0 = 0, t1 = 1; const e = [c[0] - a[0], c[1] - a[1]]; for (const [p, q] of [[-e[0], a[0] + W], [e[0], W - a[0]], [-e[1], a[1] + V], [e[1], V - a[1]]]) { if (Math.abs(p) < 1e-9) { if (q < 0) return undefined; continue; } const r = q / p; if (p < 0) t0 = Math.max(t0, r); else t1 = Math.min(t1, r); } return t0 < t1 ? [[a[0] + e[0] * t0, a[1] + e[1] * t0], [a[0] + e[0] * t1, a[1] + e[1] * t1]] : undefined; };
  b.quad(G(-W, v0 - V, 0.0672), G(W, v0 - V, 0.0672), G(W, v0 + V, 0.0672), G(-W, v0 + V, 0.0672), look(0xcfdccb, layer.paint, 0.5));
  for (const p of pieces(city, x, z, R * 1.05)) { const l = clip([(p.a[0] - x) * k, (z - p.a[1]) * k], [(p.b[0] - x) * k, (z - p.b[1]) * k]); if (!l) continue; const [a, c] = l, L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 1e-3) continue; const wide = /trunk|primary|secondary/.test(p.edge.highway) ? 1 : 0, w = wide ? 0.014 : /tertiary/.test(p.edge.highway) ? 0.009 : 0.0045, sx = -(c[1] - a[1]) / L * w, sy = (c[0] - a[0]) / L * w, e = 0.0678 + wide * 0.0004; b.quad(G(a[0] - sx, v0 + a[1] - sy, e), G(c[0] - sx, v0 + c[1] - sy, e), G(c[0] + sx, v0 + c[1] + sy, e), G(a[0] + sx, v0 + a[1] + sy, e), ROAD[wide]); }
  b.sweep(rail([[-0.02, v0], [0, v0 + 0.02], [0.02, v0], [0, v0 - 0.02]], { closed: true }), rail([[0, 0.004], [0, -0.004]]), RED, { at: { o: [x, y, z], x: [tx, 0, tz], y: [0, 1, 0], z: [nx, 0, nz] } }); b.quad(G(-0.02, v0 - 0.02, 0.0688), G(0.02, v0 - 0.02, 0.0688), G(0.02, v0 + 0.02, 0.0688), G(-0.02, v0 + 0.02, 0.0688), RED);
  const p: Plane = { o: [x + nx * 0.0665, 0, z + nz * 0.0665], tx, tz, nx, nz }; write(b, p, `${station(city, x, z).name}駅周辺案内図`, 0, y + 1.9, 0.98, 0.1, { font: 3, look: DARK, raise: 0.0015 }); write(b, { ...p, o: [x + nx * 0.069, 0, z + nz * 0.069] }, "現在地", 0.1, y + v0 + 0.035, 0.14, 0.04, { font: 3, look: RED, raise: 0.001 });
}

/** The line of yellow tiles along the middle of a pavement. */
export function guide(b: Builder, city: City, s: Side, here: Here, free: Free, depth: (k: Kerb) => number) {
  const deep: number[] = []; for (let at = 5; at < s.length - 5; at += 5) { const k = s.at(at); if (k) deep.push(depth(k)); } if (deep.length < 3) return; deep.sort((a, c) => a - c); const usual = deep[deep.length >> 1]; if (usual < 2.4) return; const back = Math.min(2.3, usual * 0.52), T = 1.2;
  const laid = city.around(...((): [number, number, number, number] => { const k = s.at(s.length / 2), x = k?.x ?? s.edge.pts[0], z = k?.z ?? s.edge.pts[2]; return [x - s.length / 2, z - s.length / 2, x + s.length / 2, z + s.length / 2]; })(), 4).flatMap(t => t.areas).filter(a => a.kind === 14).flatMap(a => a.polygons).map(([r]) => { let lx = Infinity, lz = Infinity, hx = -Infinity, hz = -Infinity; for (let i = 0; i < r.length; i += 2) { lx = Math.min(lx, r[i]); hx = Math.max(hx, r[i]); lz = Math.min(lz, r[i + 1]); hz = Math.max(hz, r[i + 1]); } return [lx, lz, hx, hz]; });
  // Kerbs swing out at crossings and round corners: the line takes the mean of the metres before and after, then goes on in tiles of its own.
  const N = Math.floor((s.length - 6) / 0.6), raw = Array.from({ length: N + 1 }, (_, i) => { const k = s.at(3 + i * 0.6); return k && depth(k) > back + 0.55 ? [k.x + k.ox * back, k.z + k.oz * back] : undefined; }), runs: number[][][] = []; let run: number[][] = [];
  for (const p of raw) { const l = run[run.length - 1]; if (p && (!l || Math.hypot(p[0] - l[0], p[1] - l[1]) < 1.1)) run.push(p); else { if (run.length > 6) runs.push(run); run = p ? [p] : []; } } if (run.length > 6) runs.push(run);
  for (const line of runs) {
    let pts = line; for (let k = 0; k < 14; k++) pts = pts.map((p, i) => i && i < pts.length - 1 ? [(pts[i - 1][0] + 2 * p[0] + pts[i + 1][0]) / 4, (pts[i - 1][1] + 2 * p[1] + pts[i + 1][1]) / 4] : p);
    const far = [0]; for (let i = 1; i < pts.length; i++) far.push(far[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const long = far[far.length - 1], at = (d: number) => { let i = 1; while (i < far.length - 1 && far[i] < d) i++; const f = Math.min(1, Math.max(0, (d - far[i - 1]) / (far[i] - far[i - 1] || 1))); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f]; };
    const lay = (d0: number, w: number, piece: string) => { const a = at(d0), c = at(d0 + w), x = (a[0] + c[0]) / 2, z = (a[1] + c[1]) / 2; if (!here(x, z) || ![a, c, [x, z]].every(([u, v]) => city.kindAt(u, v) === WALK && !city.buildingAt(u, v) && free(u, v, 0.22)) || laid.some(([lx, lz, hx, hz]) => x > lx - 0.2 - w / 2 && x < hx + 0.2 + w / 2 && z > lz - 0.2 - w / 2 && z < hz + 0.2 + w / 2)) return; b.put(piece, x, city.ground(x, z) + 0.151, z, Math.atan2(-(c[1] - a[1]), c[0] - a[0])); };
    for (let d = 0; d + T <= long; d += T) { const a = at(d), m = at(d + T / 2), c = at(d + T), bow = Math.abs((m[0] - a[0]) * (c[1] - a[1]) - (m[1] - a[1]) * (c[0] - a[0])) / T; if (bow < 0.006) lay(d, T, "road.bars4"); else for (let k = 0; k < 4; k++) lay(d + k * 0.3, 0.3, "road.bars"); }
  }
}
void STEEL; void INK; void ({} as Look);
