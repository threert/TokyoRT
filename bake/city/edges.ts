// Where surfaces end. Two large planes that simply meet, at a roof's edge, a corner, the ground or a pane, are what one
// recognises a made-up city by: whoever builds has to close each of these places with something. Here every building chooses
// how it does that, once, and then does it all round: the top of its walls, its corners, their feet, the frames of its glass.
import { rail, type Rail } from "@threert/sculpt";
import { EMISSIVE, layer } from "../layers.ts";
import { look, raise, type Builder, type Frame, type Look, type V3 } from "./build.ts";
import type { Dice } from "./data.ts";
import type { Facet, Pt } from "./mass.ts";
import { spot } from "./steel.ts";
import { write } from "./text.ts";

/** BARE=1 leaves all of this out: what the audit compares with. */
export const BARE = !!process.env.BARE;

export type Finish = {
  /** The last metres of a wall: a deep cap, sheets with standing seams, courses with open joints, blades before it, a rail over it, a roof that stands out. */
  crown: "cap" | "seams" | "courses" | "blades" | "rail" | "eaves"; out: number; pitch: number;
  corner: "angle" | "stone" | "none"; metal: Look; skin: Look; stone: Look;
  /** What the wall is made of between the last windows and its top: sheets with open joints, ribs, courses, sheets with grilles in them. */
  frieze: "panels" | "ribs" | "courses" | "grilles"; field: [number, number]; face: Look;
  /** How a sheet of glass is parted: where the bar goes across (of its height, 0: nowhere), every how many panes one opens, in its upper or lower part, which pane from the end is a shaft behind louvres. */
  sash: { bar: number; every: number; phase: number; low: boolean; shaft: number };
};
const ZINC = look(0xa2a8aa, layer.metal, 0.5, 0.6), LIT = look(0xfff0d8, EMISSIVE, 0.35, 0.5), SHADE = look(0x1e1f21, layer.paint, 0.95);
/** Stone is never blue. */
const earthy = ([r, g, c]: [number, number, number]): [number, number, number] => { const k = (r + g + c) / 3; return [Math.max(r, k * 1.03), Math.min(Math.max(g, k * 0.99), k * 1.01), Math.min(c, k * 0.93)]; };
const toned = (m: Look, k: number): Look => ({ ...m, tint: m.tint.map(v => Math.max(4, Math.min(250, v * k))) as [number, number, number] });
export function finish(kind: string, h: number, wall: Look, trim: Look, stone: Look, d: Dice): Finish {
  const dim = wall.tint[0] * 0.3 + wall.tint[1] * 0.6 + wall.tint[2] * 0.1 < 120, metal = look(d.pick([0xb9bfc1, 0x8f979b, 0x55595c, 0x34373a, 0x6b5a4a, 0xdcdcd6]), layer.metal, 0.5, 0.5), tall = kind === "glass" || kind === "tower";
  return {
    crown: kind === "house" ? "cap" : kind === "hall" ? d.weigh([[3, "seams"], [2, "cap"]] as const) : kind === "flats" ? d.weigh([[3, "cap"], [2, "courses"], [2, "rail"]] as const) : tall ? d.weigh([[2, "cap"], [2, "blades"], [1.5, "rail"]] as const) : d.weigh([[1.6, "cap"], [2, "seams"], [2.4, "courses"], [2, "blades"], [1.6, "rail"], [h < 30 ? 1.8 : 0.6, "eaves"]] as const),
    out: d.range(0.14, 0.3), pitch: d.pick([0.3, 0.38, 0.45, 0.6]), corner: d.weigh([[3, "angle"], [tall ? 0 : 1.6, "stone"], [0.6, "none"]] as const), metal, skin: d.chance(0.5) ? metal : toned(dim ? look(0xb8b4aa, layer.paint, 0.5) : look(0x5a5853, layer.paint, 0.5), d.range(0.85, 1.15)), stone: { ...stone, tint: earthy(toned(stone, dim ? 1.18 : 0.8).tint), layer: trim.layer },
    frieze: d.weigh([[3, "panels"], [1.6, "ribs"], [1.8, "courses"], [2, "grilles"]] as const), field: [d.pick([0.9, 1.2, 1.5, 1.8]), d.pick([0.45, 0.6, 0.9])], face: d.chance(0.6) ? toned({ ...wall, extra: 0 }, dim ? d.range(1.05, 1.25) : d.range(0.84, 0.97)) : toned(metal, 0.92),
    sash: { bar: d.weigh([[2, 0.72], [1.6, 0.3], [1, 0.5], [1, 0]] as const), every: d.pick([2, 3, 3, 4]), phase: d.int(4), low: d.chance(0.4), shaft: d.chance(0.55) ? 1 + d.int(2) : 0 },
  };
}
const line = (b: Builder, path: Rail, section: Pt[], m: Look, y: number, r = 0.008) => { void r; b.sweep(path, rail(section, { closed: true }), m, { at: raise(y), caps: true }); };
/** A stretch of wall without windows, from `y0` to `y1`: parted as whoever makes the parts of it has to. */
export function frieze(b: Builder, s: Finish, path: Rail, straight: Facet[], y0: number, y1: number, wall: Look) {
  if (BARE) return;
  const h = y1 - y0; if (h < 0.42) return; const what = h < 0.75 && s.frieze !== "ribs" ? "panels" : s.frieze, O = (f: Facet): V3 => [f.x, 0, f.z], ends = (f: Facet): Pt => [Math.max(0.05, f.r0 * Math.tan(Math.abs(f.a0)) + 0.02), f.w - Math.max(0.05, f.r1 * Math.tan(Math.abs(f.a1)) + 0.02)];
  line(b, path, [[-0.01, 0.045], [0.07, 0.02], [0.07, -0.035], [0.03, -0.05], [-0.01, -0.05]], s.stone, y0, 0.006);
  if (what === "courses") { const n = Math.max(1, Math.round((h - 0.06) / 0.42)), t = (h - 0.06) / n; for (let i = 0; i < n; i++) line(b, path, [[-0.01, t - 0.03], [0.035, t - 0.03], [0.035, 0], [-0.01, 0]], toned(s.face, i % 2 ? 0.95 : 1.03), y0 + 0.06 + i * t, 0.008); return; }
  for (const f of straight) {
    const [a, e] = ends(f), w = e - a; if (w < 0.4) continue;
    if (what === "ribs") { const n = Math.max(1, Math.round(w / 0.34)); for (let i = 0; i <= n; i++) { const u = a + 0.04 + (w - 0.08) * i / n; b.slab(O(f), f.tx, f.tz, u - 0.035, u + 0.035, y0 + 0.02, y1, -0.01, 0.055, s.face, { bevel: 0.01, skip: "bd" }); } continue; }
    const n = Math.max(1, Math.round(w / s.field[0])), m = Math.max(1, Math.round((h - 0.06) / s.field[1])), p = w / n, t = (h - 0.06) / m, G = 0.007;
    for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
      const u0 = a + i * p + G, u1 = a + (i + 1) * p - G, v0 = y0 + 0.06 + j * t + G, v1 = y0 + 0.06 + (j + 1) * t - G, k = 0.97 + ((i * 7 + j * 5) % 4) * 0.02;
      if (what === "grilles" && j === m >> 1 && i % 3 === s.sash.phase % 3 && p > 0.7 && t > 0.3) { b.slab(O(f), f.tx, f.tz, u0, u1, v0, v1, -0.01, 0.012, SHADE, { bevel: 0, skip: "b" }); const c = Math.max(3, Math.round((v1 - v0) / 0.07)); for (let q = 0; q < c; q++) b.slab(O(f), f.tx, f.tz, u0 + 0.03, u1 - 0.03, v0 + (q + 0.25) * (v1 - v0) / c, v0 + (q + 0.7) * (v1 - v0) / c, 0.01, 0.034, s.metal, { bevel: 0, skip: "blr" }); for (const [x0, x1, q0, q1] of [[u0, u0 + 0.035, v0, v1], [u1 - 0.035, u1, v0, v1], [u0, u1, v0, v0 + 0.035], [u0, u1, v1 - 0.035, v1]]) b.slab(O(f), f.tx, f.tz, x0, x1, q0, q1, 0, 0.042, s.metal, { bevel: 0.003, skip: "b" }); continue; }
      b.slab(O(f), f.tx, f.tz, u0, u1, v0, v1, -0.01, 0.026, toned(s.face, k), { bevel: 0, skip: "b" });
    }
  }
}
/** One pane of a glass front, `w` out from the wall: the bar across it, and the frame of what opens. */
export function sash(b: Builder, s: Finish, f: Facet, u0: number, u1: number, y0: number, y1: number, w: number, m: Look, i: number, o: { must?: boolean } = {}) {
  if (BARE) return;
  const O: V3 = [f.x, 0, f.z], h = y1 - y0, W = u1 - u0; if (h < 0.9 || W < 0.4) return; const bar = s.sash.bar || (o.must || W * h > 3.2 ? 0.72 : 0), y = y0 + h * bar;
  if (bar) b.slab(O, f.tx, f.tz, u0, u1, y - 0.026, y + 0.026, w - 0.03, w + 0.03, m, { bevel: 0, skip: "blr" });
  if ((i + s.sash.phase) % s.sash.every) return; const [a, c] = !bar ? [y0, y0 + Math.min(h, 0.9)] : bar > 0.6 ? s.sash.low ? [y0, y] : [y, y1] : s.sash.low || bar < 0.4 ? [y0, y] : [y, y1], e = 0.04;
  for (const [x0, x1, v0, v1] of [[u0 + 0.01, u0 + 0.01 + e, a + 0.03, c - 0.03], [u1 - 0.01 - e, u1 - 0.01, a + 0.03, c - 0.03], [u0 + 0.01, u1 - 0.01, a + 0.03, a + 0.03 + e], [u0 + 0.01, u1 - 0.01, c - 0.03 - e, c - 0.03]]) b.slab(O, f.tx, f.tz, x0, x1, v0, v1, w - 0.02, w + 0.02, m, { bevel: 0, skip: "b" });
  b.slab(O, f.tx, f.tz, (u0 + u1) / 2 - 0.05, (u0 + u1) / 2 + 0.05, a + 0.035, a + 0.06, w + 0.02, w + 0.045, ZINC, { bevel: 0, skip: "b" });
}
/** The top of a wall along `path`, up to `y`; its last windows end at `head`. `closed`: it has a coping already. */
export function crown(b: Builder, s: Finish, { path, list }: { path: Rail; list: Facet[] }, y: number, head: number, wall: Look, o: { street: boolean; closed: boolean; thick: number; covered: boolean; /** Fins or ribs run up over it. */ open: boolean }): number {
  if (BARE) return y;
  const room = y - head, D = s.out, straight = list.filter(f => !f.curved && f.w > 0.5);
  // On walls that only neighbours see a folded sheet is enough, and spouts for what the gutter does not take.
  if (!o.closed) line(b, path, [[-o.thick, -0.02], [-o.thick, 0.045], [0.045, 0.055], [0.045, -0.05], [0.02, -0.05], [0.02, -0.02]], s.metal, y, 0.004);
  if (!o.street) { line(b, path, [[-0.01, -0.1], [0.05, -0.12], [0.05, -0.2], [-0.01, -0.22]], s.metal, y, 0.004); for (const f of straight) for (let u = 2.2; u < f.w - 1; u += 5.5) b.bar([spot(f, u, y - 0.32, -0.05), spot(f, u, y - 0.35, 0.16)], 0.035, ZINC, 8); return y - 0.25; }
  // The top of a street wall is parted where its own finish does not do so.
  const kind = o.covered ? "cap" : room < 0.75 && (s.crown === "seams" || s.crown === "courses" || s.crown === "blades") ? "cap" : s.crown, low = Math.max(head + 0.22, y - 3.2);
  if (kind === "cap" || kind === "seams" || kind === "rail") {
    // It stands out, throws the rain off its edge, and a dark gap parts it from the wall.
    line(b, path, [[-0.01, 0.03], [D, 0.012], [D, -0.17], [D - 0.045, -0.17], [D - 0.045, -0.125], [-0.01, -0.125]], s.metal, y, 0.006); line(b, path, [[-0.01, -0.12], [0.03, -0.12], [0.03, -0.19], [-0.01, -0.19]], SHADE, y, 0); line(b, path, [[-0.01, -0.19], [D * 0.42, -0.19], [D * 0.34, -0.3], [-0.01, -0.33]], s.metal, y, 0.006);
  }
  if ((kind === "cap" || kind === "eaves" || kind === "rail") && !o.open) frieze(b, s, path, straight, Math.max(head + 0.1, y - 4.5), y - 0.37, wall);
  else if (!o.open && low > head + 0.8) frieze(b, s, path, straight, Math.max(head + 0.1, low - 3), low - 0.16, wall);
  if (kind === "seams") {
    line(b, path, [[-0.01, 0], [0.018, 0], [0.018, low - y + 0.34], [-0.01, low - y + 0.34]], s.skin, y - 0.32, 0); line(b, path, [[-0.01, 0.05], [0.08, 0.02], [0.08, -0.04], [-0.01, -0.06]], s.metal, low, 0.006);
    for (const f of straight) { const n = Math.max(1, Math.round((f.w - 0.1) / s.pitch)); for (let i = 0; i <= n; i++) { const u = 0.05 + (f.w - 0.1) * i / n; b.slab([f.x, 0, f.z], f.tx, f.tz, u - 0.013, u + 0.013, low + 0.02, y - 0.32, 0.016, 0.055, toned(s.skin, 1.06), { bevel: 0.004, skip: "bd" }); } }
  } else if (kind === "courses") {
    // Courses of the wall's own stuff, their joints open, over a moulding that ends them.
    const n = Math.max(1, Math.round((y - 0.16 - low) / Math.max(0.3, s.pitch))), h = (y - 0.16 - low) / n; for (let i = 0; i < n; i++) line(b, path, [[-0.01, h - 0.035], [0.05, h - 0.035], [0.05, 0], [-0.01, 0]], toned(wall, i % 2 ? 0.95 : 1.02), low + i * h, 0.01);
    line(b, path, [[-0.01, 0.05], [D * 0.7, 0.0], [D * 0.7, -0.07], [D * 0.4, -0.11], [-0.01, -0.14]], s.stone, low, 0.01); line(b, path, [[-0.01, 0.03], [D, 0.012], [D, -0.1], [D * 0.55, -0.16], [-0.01, -0.18]], s.stone, y, 0.01);
  } else if (kind === "blades") {
    for (const v of [low + 0.06, y - 0.1, (low + y) / 2]) line(b, path, [[0.05, 0.03], [0.11, 0.03], [0.11, -0.03], [0.05, -0.03]], s.metal, v, 0.004); line(b, path, [[-0.01, 0], [0.012, 0], [0.012, low - y], [-0.01, low - y]], toned(wall, 0.62), y, 0);
    for (const f of straight) { const n = Math.max(2, Math.round((f.w - 0.12) / (s.pitch * 0.55))); for (let i = 0; i <= n; i++) { const u = 0.06 + (f.w - 0.12) * i / n; b.slab([f.x, 0, f.z], f.tx, f.tz, u - 0.016, u + 0.016, low - 0.04, y + 0.12, 0.1, 0.1 + D * 0.8, s.metal, { bevel: 0, skip: "" }); } }
  } else if (kind === "eaves") {
    const E = 0.35 + D * 1.7; line(b, path, [[-0.02, 0.06], [E, 0.03], [E, -0.1], [E - 0.05, -0.13], [-0.02, -0.19]], s.metal, y, 0.012); line(b, path, [[-0.01, -0.18], [0.09, -0.18], [0.06, -0.32], [-0.01, -0.36]], s.stone, y, 0.008);
    for (const f of straight) { const n = Math.max(1, Math.round(f.w / 1.7)); for (let i = 0; i < n; i++) { const u = f.w * (i + 0.5) / n; b.slab([f.x, 0, f.z], f.tx, f.tz, u - 0.05, u + 0.05, y - 0.165, y - 0.145, E * 0.6 - 0.05, E * 0.6 + 0.05, LIT, { bevel: 0.002 }); } for (let i = 0; i <= n; i++) { const u = Math.min(f.w - 0.05, Math.max(0.05, f.w * i / n)); b.slab([f.x, 0, f.z], f.tx, f.tz, u - 0.03, u + 0.03, y - 0.36, y - 0.12, 0, E * 0.62, s.stone, { bevel: 0.006, skip: "bt" }); } }
   
  }
  if (kind === "rail") { for (const h of [0.95, 0.62, 0.32]) b.sweep(path, rail(Array.from({ length: 7 }, (_, i): Pt => { const a = -i / 7 * Math.PI * 2; return [-0.07 + Math.cos(a) * 0.021, h + Math.sin(a) * 0.021]; }), { closed: true }), s.metal, { at: raise(y), caps: true }); for (const f of straight) { const n = Math.max(1, Math.round(f.w / 1.35)); for (let i = 0; i <= n; i++) { const u = Math.min(f.w - 0.08, Math.max(0.08, f.w * i / n)); b.beam(spot(f, u, y, -0.07), spot(f, u, y + 0.96, -0.07), 0.024, 0.05, s.metal, 0.003); } } }
  const field = !o.open && (kind === "cap" || kind === "eaves" || kind === "rail"); return field ? Math.min(y - 0.37, Math.max(head + 0.1, y - 4.5)) - 0.06 : !o.open && low > head + 0.8 ? Math.max(head + 0.1, low - 3) - 0.06 : (kind === "seams" || kind === "courses" || kind === "blades" ? low : y - 0.37) - 0.06;
}
/** The slanting or stepped top of a wall that is no rectangle: a coping along it. */
export function ridges(b: Builder, s: Finish, f: Facet, inside: (u: number, y: number) => boolean) {
  if (BARE) return;
  const o = f.outline!; for (let i = 0; i < o.length; i++) { const a = o[i], c = o[(i + 1) % o.length], l = Math.hypot(c[0] - a[0], c[1] - a[1]); if (l < 0.3 || Math.abs(c[0] - a[0]) < l * 0.12 || !inside((a[0] + c[0]) / 2, (a[1] + c[1]) / 2 - 0.08) || Math.min(a[1], c[1]) < f.y0 + 1) continue; b.beam(spot(f, a[0], a[1] + 0.015, -0.05), spot(f, c[0], c[1] + 0.015, -0.05), 0.24, 0.07, s.metal, 0); b.beam(spot(f, a[0], a[1] - 0.09, 0.02), spot(f, c[0], c[1] - 0.09, 0.02), 0.05, 0.07, toned(s.metal, 0.8), 0); }
}
/** What is bent round an outer corner: `w` along each wall, from `y0` to `y1`, `out` metres proud. */
export function bent(b: Builder, f: Facet, g: Facet, w: number, y0: number, y1: number, out: number, m: Look, e = 0.004, w2 = w) {
  const t = f.r1 * Math.tan(Math.abs(f.a1)), A = Math.min(f.w - 0.02, t + w), C = Math.min(g.w - 0.02, t + w2), p = (q: Facet, u: number): Pt => [q.x + q.tx * u, q.z + q.tz * u];
  b.sweep(rail([p(f, f.w - A), [g.x, g.z], p(g, C)], { radius: i => i === 1 ? f.r1 : 0, tolerance: 0.008, turn: 0.55 }), rail([[-0.02, y1], [out, y1], [out, y0], [-0.02, y0]], { closed: true, /* Worn where one can touch it. */ radius: i => y1 < f.y0 + 5 && (i === 1 || i === 2) ? e : 0, tolerance: 0.004 }), m, { caps: true });
}
/** Corners rounder than this are made of the wall itself. */
export const ROUND = 0.06;
/** An outer corner of two walls from `y0` to `y1`: an angle of metal, or stones a little proud, each a hand high of the next. */
export function corner(b: Builder, s: Finish, f: Facet, g: Facet, y0: number, y1: number, wide: number, wall: Look, foot: Look, first: number) {
  if (BARE) return;
  if (y1 - y0 < 1) return;
  if (f.r1 > ROUND) {
    // Pieces that were cast or cut round, one over the other.
    const at = [y0, ...(first > y0 + 0.6 && first < y1 - 0.6 ? [first] : []), y1]; for (let k = 0; k + 1 < at.length; k++) { const n = Math.max(1, Math.round((at[k + 1] - at[k]) / (at[k] < first ? 0.9 : 1.25))), h = (at[k + 1] - at[k]) / n; for (let i = 0; i < n; i++) bent(b, f, g, 0.02, at[k] + i * h + 0.007, at[k] + (i + 1) * h - 0.007, 0.02, { ...toned(at[k] < first - 0.1 ? foot : wall, 0.975 + (i * 7 % 4) * 0.017), extra: 10 }, 0.004); } return;
  }
  if (s.corner === "none") return;
  if (s.corner === "angle") { bent(b, f, g, Math.min(0.085, wide), y0, y1, 0.02, s.metal, 0.005); return; }
  const n = Math.max(1, Math.round((y1 - y0) / 0.62)), h = (y1 - y0) / n; for (let i = 0; i < n; i++) bent(b, f, g, Math.min(wide, i % 2 ? 0.24 : 0.17), y0 + i * h + 0.012, y0 + (i + 1) * h - 0.012, 0.035, toned(s.stone, 0.94 + (i * 7 % 5) * 0.03), 0.012, Math.min(wide, i % 2 ? 0.17 : 0.24));
}
const PLATES = [0x1d4f91, 0x1d4f91, 0x1f7a4d, 0xe9e7df], CHIPS = [0xe9e6da, 0xd9342b, 0xf1c232, 0x2f6fb0, 0x2b2d30, 0x3f9a5f, 0xe7793a];
/** The foot of a corner on a street, where carts and cars go by: something that takes the knock, the number of the block over it, and what collects there. */
export function guard(b: Builder, s: Finish, f: Facet, g: Facet, y: number, d: Dice, o: { cars: boolean; /** How far the foot of the wall stands out: what goes round the corner goes round that as well. */ foot: number; clear: (f: Facet, u: number, half: number, y0: number, y1: number) => boolean }) {
  if (BARE) return;
  const more = Math.max(0, o.foot + 0.008 - 0.034), both = (w: number, y0: number, y1: number, out: number, m: Look, e = 0.004) => bent(b, f, g, w, y + y0, y + y1, out + more, m, e), bend = f.r1 * Math.tan(Math.abs(f.a1));
  const what = d.weigh([[2, "steel"], [o.cars ? 2 : 0.6, "stripes"], [2, "stone"], [1.4, "rubber"]] as const);
  if (what === "steel") { both(0.12, 0.06, 1.15, 0.042, ZINC); for (const v of [0.24, 0.6, 1.0]) for (const [q, u] of [[f, f.w - bend - 0.085], [g, bend + 0.085]] as const) b.bar([spot(q, u, y + v, more + 0.036), spot(q, u, y + v, more + 0.05)], 0.009, ZINC, 6); }
  else if (what === "stripes") for (let i = 0; i < 7; i++) both(0.14, 0.12 + i * 0.13, 0.12 + (i + 1) * 0.13 - 0.001, 0.034, i % 2 ? look(0x232425, layer.paint, 0.7) : look(0xe6b417, layer.paint, 0.6), 0);
  else if (what === "stone") {
    const k=d.range(.42,.75);
    const free=(q:Facet,side:number)=>o.clear(q,side>0?bend+.2:q.w-bend-.2,.156,y+.08,y+k+.05);
    const a=free(f,-1)?.34:.132,c=free(g,1)?.34:.132;
    bent(b,f,g,a,y-.3,y+k,.085+more,s.stone,.03,c);
    bent(b,f,g,a-.04,y+k,y+k+.05,.05+more,toned(s.stone,.9),.015,c-.04);
  }
  else { both(0.12, 0.2, 0.95, 0.045, look(0x2d2e30, layer.paint, 0.85), 0.016); for (const v of [0.42, 0.72]) both(0.121, v, v + 0.06, 0.047, look(0xe6c21a, layer.paint, 0.5), 0.002); }
  // On one of the two walls: the block's plate, a box with its pipe, bills one over the other.
  const [q, sign] = d.chance(0.5) ? [f, -1] as const : [g, 1] as const, U = (a: number) => sign < 0 ? q.w - bend - a : bend + a, at: Frame = { o: [q.x, 0, q.z], x: [q.tx, 0, q.tz], y: [0, 1, 0], z: [q.nx, 0, q.nz] }, on = (w: number) => ({ o: [q.x + q.nx * w, 0, q.z + q.nz * w] as V3, tx: q.tx, tz: q.tz, nx: q.nx, nz: q.nz });
  if (d.chance(0.75) && o.clear(q, U(0.32), 0.1, y + 1.9, y + 2.55)) { const c = d.pick(PLATES), ink = look(c === 0xe9e7df ? 0x1d3f7a : 0xf4f3ee, layer.paint, 0.4); b.plate(at, U(0.32), y + 2.22, 0.15, 0.6, 0, 0.012, 0.012, 0.004, look(c, layer.paint, 0.35)); write(b, on(0.0125), `${1 + d.int(5)}丁目`, U(0.32), y + 2.32, 0.09, 0.32, { font: 2, look: ink, raise: 0.0015, vertical: true }); write(b, on(0.0125), String(1 + d.int(38)), U(0.32), y + 2.03, 0.11, 0.13, { font: 3, look: ink, raise: 0.0015 }); }
  if (d.chance(0.6) && o.clear(q, U(0.62), 0.2, y + 0.9, y + 3)) { const m = look(d.pick([0xb8bab6, 0xa7a496, 0x8d9294]), layer.paint, 0.55), u = U(0.62), h = d.range(0.42, 0.62), v = y + 1.15; b.plate(at, u, v + h / 2, 0.32, h, 0, 0.14, 0.012, 0.008, m); b.plate(at, u, v + h / 2, 0.27, h - 0.05, 0.14, 0.146, 0.008, 0.002, toned(m, 1.05)); b.slab(at.o, q.tx, q.tz, u + 0.09, u + 0.105, v + h * 0.45, v + h * 0.6, 0.146, 0.16, SHADE, { bevel: 0.002 }); const top = v + h + d.range(1, 2.2); b.bar([spot(q, u - 0.06, v + h, 0.05), spot(q, u - 0.06, top, 0.05), spot(q, u - 0.06, top + 0.05, -0.02)], 0.016, ZINC, 6); for (let k = v + h + 0.3; k < top; k += 0.6) b.slab(at.o, q.tx, q.tz, u - 0.1, u - 0.02, k, k + 0.02, 0, 0.068, ZINC, { bevel: 0.002, skip: "b" }); b.bar([spot(q, u + 0.05, v, 0.05), spot(q, u + 0.05, y - 0.1, 0.05)], 0.02, ZINC, 6); }
  for (let i = 0, n = d.int(6); i < n; i++) { const a = d.range(0.2, 0.9), w = d.range(0.04, 0.1), h = w * d.range(0.6, 1.5), v = y + d.range(1.1, 1.9); if (o.clear(q, U(a), w, v - 0.1, v + 0.1)) b.slab(at.o, q.tx, q.tz, U(a) - w / 2, U(a) + w / 2, v - h / 2, v + h / 2, 0, 0.0016, look(d.pick(CHIPS), layer.paint, 0.45), { bevel: 0, skip: "blrtd" }); }
}
/** A frame round panes that are drawn one beside the other, `w` out from the wall; bars across it at the heights `across`. */
export function casing(b: Builder, f: Facet, u0: number, u1: number, y0: number, y1: number, w: number, m: Look, across: number[] = [], t = 0.06, d = 0.055) {
  if (BARE) return;
  const at: Frame = { o: [f.x + f.nx * w, 0, f.z + f.nz * w], x: [f.tx, 0, f.tz], y: [0, 1, 0], z: [f.nx, 0, f.nz] }, o: V3 = at.o; if (u1 - u0 < 0.4 || y1 - y0 < 0.4) return;
  b.sweep(rail([[u0, y0], [u0, y1], [u1, y1], [u1, y0]], { closed: true }), rail([[-t * 0.6, -0.03], [-t * 0.6, d * 0.55], [-t * 0.2, d * 0.55], [-t * 0.2, d], [t * 0.55, d], [t * 0.55, -0.03]], { radius: i => i > 0 && i < 5 ? 0.004 : 0 }), m, { at });
  for (const y of across) if (y > y0 + 0.4 && y < y1 - 0.4) b.slab(o, f.tx, f.tz, u0, u1, y - 0.05, y + 0.05, -0.02, d * 1.25, m, { bevel: 0.008, skip: "blr" });
}
/** The head of a rain pipe under the edge of a roof. */
export function hopper(b: Builder, f: Facet, u: number, y: number, tint: number) {
  if (BARE) return;
  const m = look(tint, layer.paint, 0.55), o: V3 = [f.x, 0, f.z]; b.slab(o, f.tx, f.tz, u - 0.12, u + 0.12, y - 0.06, y + 0.17, 0, 0.17, m, { bevel: 0.012, skip: "b" }); b.slab(o, f.tx, f.tz, u - 0.14, u + 0.14, y + 0.15, y + 0.19, -0.01, 0.19, m, { bevel: 0.006, skip: "b" }); b.slab(o, f.tx, f.tz, u - 0.07, u + 0.07, y - 0.15, y - 0.06, 0.01, 0.14, m, { bevel: 0.01, skip: "b" }); b.finished.push(spot(f, u, y, 0));
}
