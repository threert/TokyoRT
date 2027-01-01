// What a shop front is made of besides its glass and its door: the channels the glass stands in, the track and the threshold of
// the door, guides and grips of a shutter, flashing over the head, a step or two where the street lies lower. In metres along
// the wall, over the floor of the shop and out of the wall.
import { look, type Builder, type Frame, type Look, type V3 } from "./build.ts";
import { Dice, LOT, PARK, WALK, type City } from "./data.ts";
import type { Trade } from "./interior.ts";
import { layer } from "../layers.ts";
import type { Facet } from "./mass.ts";
import { floor } from "./street.ts";

const GASKET: Look = { ...look(0x292925, layer.paint, 0.83), cavity: 115 }, RAIL = look(0x8e918f, layer.metal, 0.46, 0.68), LENS = look(0x182129, layer.paint, 0.23), STONE = look(0x76726a, layer.granite, 0.72), SHADE = look(0x403b35, layer.metal, 0.67, 0.42);
const BEZEL = look(0x666961, layer.metal, 0.44, 0.51), NICKEL = look(0xbcbdb4, layer.metal, 0.28, 0.74), RECESS: Look = { ...look(0x1b1d1e, layer.paint, 0.9), cavity: 152 }, RUBBER = look(0x363639, layer.paint, 0.86);

/** Parts before a wall, from the floor of the shop at `base`. */
function carpenter(b: Builder, f: Pick<Facet, "tx" | "tz">, base: V3) {
  return (u0: number, u1: number, v0: number, v1: number, w0: number, w1: number, m: Look, bevel = 0) => { if (u1 - u0 > 0.003 && v1 - v0 > 0.003 && w1 - w0 > 0.003) b.slab(base, f.tx, f.tz, u0, u1, v0, v1, w0, w1, m, { bevel, skip: "b" }); };
}

export type Bay = { left: number; right: number; top: number; /** Where the door begins, and how wide it is: 0 without one. */ door: number; width: number; /** It slides by itself. */ sliding: boolean; trade: Trade; awning: boolean; frame: number; busy: number };
export function shopFittings(b: Builder, f: Facet, base: V3, s: Bay) {
  const { left: a, right: e, top, door: u, width: w } = s; if (e - a < 0.9 || top < 2) return;
  const d = new Dice(f.x, f.z, base[1], a, 557), box = carpenter(b, f, base), jamb = look(s.frame, layer.metal, 0.52, 0.43), lip = s.trade === "food" ? 0.13 : 0.075;
  // The channels at the foot of the glass, on both sides of the door.
  for (const [x, X] of w > 0 ? [[a, u], [u + w, e]] : [[a, e]]) if (X - x > 0.32) { const up = d.pick([0.105, 0.145, 0.19]); box(x, X, 0.047, up, -0.22, 0.025, jamb, 0.005); box(x, X, up, up + 0.027, -0.195, lip, RAIL, 0.004); box(x, X, up - 0.042, up, -0.06, lip - 0.021, GASKET); }
  if (w > 0) {
    // Feet rub the middle of a threshold bright, the more of them come.
    const end = u + w, mid = u + w / 2, wear = Math.min(1, s.busy * 0.72 + (s.sliding ? 0.28 : 0.04)), span = w * (0.23 + wear * 0.18);
    box(u + 0.02, end - 0.02, 0.036, 0.055, -0.19, 0.045, STONE); box(u + 0.04, end - 0.04, 0.055, 0.064, -0.13, -0.055, GASKET); box(mid - span, mid + span, 0.064, 0.069, -0.116, -0.07, look(0x9c9991, layer.metal, 0.48 - 0.22 * wear, 0.68));
    if (s.sliding) { const y = top * 0.815; box(u + 0.015, end - 0.015, y, y + 0.146, -0.2, -0.039, jamb, 0.008); /* What sees somebody come. */ box(mid - 0.131, mid + 0.131, y + 0.021, y + 0.116, -0.05, 0.021, GASKET, 0.01); box(mid - 0.087, mid + 0.087, y + 0.029, y + 0.072, 0.018, 0.032, LENS); }
  }
  // Flashing keeps the rain off the glass where no cloth does.
  if (!s.awning && top >= 2.24 && f.gap > 1 && e - a > 1.75) { const z = s.trade === "food" ? 0.32 : d.range(0.13, 0.24); box(a + 0.025, e - 0.025, top - 0.012, top + 0.067, -0.18, z, jamb, 0.006); box(a + 0.026, e - 0.026, top - 0.049, top - 0.011, z - 0.029, z, RAIL); }
}

/** What belongs to the piece "shop.shutter" (2.6 m by 2.6 m) but does not grow with it: lock and grips have the size of a hand. `u` is its middle, `v` its foot, `w` where it stands. */
export function shutterFittings(b: Builder, f: Pick<Facet, "x" | "z" | "tx" | "tz" | "nx" | "nz">, base: V3, u: number, v: number, w: number, width: number, height: number) {
  const box = carpenter(b, f, base), at: Frame = { o: base, x: [f.tx, 0, f.tz], y: [0, 1, 0], z: [f.nx, 0, f.nz] }, /** The crown of a rib. */ rib = (i: number) => v + (0.1375 + 0.075 * i) * height / 2.6, lock = rib(5), grip = rib(1);
  box(u - 0.111, u + 0.111, lock - 0.026, lock + 0.026, w - 0.026, w - 0.007, BEZEL, 0.003); box(u - 0.105, u + 0.105, lock - 0.021, lock + 0.021, w - 0.008, w - 0.003, NICKEL); b.plate(at, u, lock, 0.04, 0.04, w - 0.004, w + 0.008, 0.019, 0.002, BEZEL, NICKEL); box(u - 0.003, u + 0.003, lock - 0.011, lock + 0.01, w + 0.006, w + 0.01, RECESS);
  // A wide one is pulled with both hands.
  for (const x of width < 1.54 ? [u] : [u - width * 0.185, u + width * 0.185]) { box(x - 0.095, x + 0.095, grip - 0.026, grip + 0.026, w - 0.024, w - 0.008, BEZEL, 0.003); box(x - 0.083, x + 0.083, grip - 0.02, grip + 0.018, w - 0.01, w - 0.006, RECESS); box(x - 0.084, x + 0.084, grip + 0.008, grip + 0.023, w - 0.009, w + 0.009, NICKEL, 0.002); }
  for (const side of [-1, 1]) { const x = u + side * width * 1.246 / 2.6; box(x - 0.009, x + 0.009, v + 0.063, v + height - 0.01, w - 0.025, w - 0.007, RUBBER); }
}
/** The guides at both ends of a front of shutters, and the worn rail at its foot. */
export function shutterFrame(b: Builder, f: Facet, base: V3, a: number, e: number, top: number) {
  const box = carpenter(b, f, base); for (const x of [a + 0.052, e - 0.052]) box(x - 0.052, x + 0.052, 0.055, top + 0.03, -0.09, 0.082, RAIL, 0.006); box(a + 0.104, e - 0.104, 0.045, 0.14, 0.01, 0.067, SHADE);
}

/** A folded edge over the joint between two storeys, that throws the water clear of the wall. Not on windows or under boards: `a` to `c` and `y0` to `y1` are bare wall. */
export function dripEdges(b: Builder, f: Facet, levels: readonly number[], a: number, c: number, y0: number, y1: number, wall: Look) {
  if (c - a < 2.5 || y1 - y0 < 2.2 || f.curved || f.gap < 1.5) return;
  const metal: Look = { ...RAIL, tint: wall.tint.map(v => Math.round(v * 0.78)) as Look["tint"] }, box = carpenter(b, f, [f.x, 0, f.z]), x = a + 0.09, end = c - 0.09;
  for (const y of levels) if (y > y0 + 0.25 && y < y1 - 0.25 && y < levels[0] + 19) {
    box(x, end, y - 0.05, y + 0.042, -0.011, 0.115, metal, 0.005); box(x, end, y - 0.103, y - 0.049, 0.087, 0.115, SHADE);
    const n = Math.max(1, Math.ceil((end - x) / 2.8)); for (let i = 0; i <= n; i++) { const u = x + (end - x) * i / n; box(u - 0.044, u + 0.044, y - 0.17, y - 0.049, -0.013, 0.078, metal); }
  }
}

/** The ground before a door: how high it is, and of which kind, `u` metres beside its middle and `w` before the wall. */
export type Site = (u: number, w: number) => { height: number; kind: number };
export type Steps = { half: number; drop: number; count: number; foot: number };
const RUN = 0.286, FACE = 0.047, TREAD = 0.063, open = (k: number) => k === LOT || k === WALK || k === PARK;
/** One or two steps down from a door to the street, where it lies lower, as the building code has them; undefined where none are needed or there is no room. */
export function entrySteps(width: number, threshold: number, at: Site): Steps | undefined {
  if (width < 0.92) return;
  const half = Math.min(0.76, width / 2 - 0.033), across = [-half, -half / 2, 0, half / 2, half], near = across.map(u => threshold - at(u, 0.27).height); if (near[2] <= 0.173 && Math.max(...near) < 0.205) return;
  next: for (const count of [1, 2]) {
    const end = FACE + RUN * count, falls = across.map(u => threshold - at(u, end).height), low = Math.min(...falls), high = Math.max(...falls), drop = (falls[2] + 0.25 * (low + high - 2 * falls[2])) / (count + 1); if (drop > 0.18 || drop < 0.083 || high - drop * count > 0.207 || low - drop * count < 0.056) continue;
    let walk = false; for (const u of across) for (let j = 0; j <= count * 3; j++) { const g = at(u, FACE + RUN * j / 3); if (!open(g.kind)) return; if (g.kind === WALK) walk = true; if (g.height > threshold - drop * Math.max(1, Math.ceil(j / 3)) - 0.031) continue next; }
    // Whoever passes on the pavement has 1.25 m left.
    if (walk) for (const u of [-half, 0, half]) for (const more of [0.22, 0.55, 0.89, 1.25]) if (!open(at(u, end + more).kind)) return;
    return { half, drop, count, foot: threshold - high - 0.135 };
  }
}
const NOSING = look(0x998c76, layer.metal, 0.57, 0.44), SPECKLE = look(0x8d8984, layer.granite, 0.68), BED = look(0x55504b, layer.concreteWorn, 0.88), SLABS = [0x787574, 0x77736c, 0x706b66, 0x807f7b, 0x716c69].map(n => look(n, layer.granite, 0.64));
/** Steps before a door whose middle is at `u`. */
export function shopSteps(b: Builder, city: City, f: Facet, base: V3, u: number, width: number): Steps | undefined {
  const s = entrySteps(width, base[1] + TREAD, (v, w) => { const x = base[0] + (u + v) * f.tx + w * f.nx, z = base[2] + (u + v) * f.tz + w * f.nz; return { height: floor(city, x, z), kind: city.kindAt(x, z) }; }); if (!s) return;
  const box = carpenter(b, f, base), { half, drop, count } = s, n = Math.max(3, Math.round(half * 2 / 0.315)), span = (2 * half - 0.004) / n;
  for (let i = 0; i < count; i++) {
    const y = TREAD - drop * (i + 1), w = FACE + RUN * i, end = w + RUN; box(u - half, u + half, s.foot - base[1], y - 0.0025, w - 0.013, end - 0.013, BED, 0.003);
    for (let j = 0; j < n; j++) { const t = u - half + 0.002 + span * j; box(t + 0.002, t + span - 0.002, y - 0.029, y, w, end, SLABS[(j + 3 * i) % 5], 0.003); box(t + 0.003, t + span - 0.003, y - drop + 0.01, y - 0.029, end - 0.017, end - 0.009, SPECKLE); }
    // Rubber in a metal carrier, against slipping.
    box(u - half + 0.024, u + half - 0.024, y - 0.004, y + 0.002, end - 0.066, end - 0.016, NOSING, 0.001); for (const r of [0.029, 0.046]) box(u - half + 0.036, u + half - 0.036, y + 0.001, y + 0.004, end - r - 0.005, end - r + 0.005, RUBBER);
  }
  return s;
}
