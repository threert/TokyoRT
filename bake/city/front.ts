// How a front is put together as a whole, before anything hangs on it: walks before its glass on every floor, balconies set into
// it, a frame round all of it, a deep lattice, an outside stair in a recess, a lit box to each floor. This is what gives a
// street its light and shade from further off, where windows are only lines.
import { rail, type Rail } from "@threert/sculpt";
import { kit } from "../kit/index.ts";
import { EMISSIVE, layer } from "../layers.ts";
import { look, raise, type Builder, type Look, type V3 } from "./build.ts";
import type { Dice } from "./data.ts";
import type { Facet, Pt } from "./mass.ts";
import { board, colours, fontFor, formFor, name } from "./signs.ts";

export type Scheme = {
  kind: "none" | "gallery" | "loggia" | "portal" | "deep";
  /** Metres that it stands out, or goes in; the first floor that has it. */ d: number; from: number;
  /** What keeps people from falling. */ rail: "rods" | "glass" | "solid" | "bars";
  /** Share of the front, and at which end, if it is not all of it. */ part: number; end: 0 | 1;
  metal: Look; edge: Look; frame: Look; /** Width of a frame's legs. */ leg: number;
  /** At which end there is an open stair. */ stair?: 0 | 1; /** Height of the lit box that each floor has over its windows. */ boxes: number; lamps: boolean;
};
const NONE: Scheme["kind"] = "none", METALS = [0xd9dcdd, 0xb4babd, 0x8b9296, 0x4b4f53, 0x33373a, 0xe9e7e0, 0x6d5a48], ZINC = look(0xa4aaad, layer.metal, 0.5, 0.6);
/** Which one a building has, by its use, its height and how much trade there is round it. */
export function scheme(kind: string, o: { street: boolean; h: number; storeys: number; shop: boolean; width: number; busy: number; wall: Look; accent: Look }, d: Dice): Scheme {
  const { h, storeys: n, busy } = o, tall = o.street && n >= 3 && h > 8.4, low = o.street && !tall && n >= 2 && h > 5.6 && (kind === "zakkyo" || kind === "office"), metal = look(d.pick(METALS), layer.paint, 0.45), pale = look(d.pick([0xc9c5bb, 0xb7b3aa, 0xd6d3cb, 0xa9a7a2]), layer.concrete, 0.85);
  const what = low ? d.weigh([[2.2, "none"], [1.4, "portal"], [1, "loggia"]] as const) : !tall ? NONE : kind === "zakkyo" ? d.weigh([[0.8, "none"], [2.4, "gallery"], [2.2, "loggia"], [1.7, "portal"], [0.8, "deep"]] as const) : kind === "office" ? d.weigh([[0.9, "none"], [1.6, "gallery"], [0.6, "loggia"], [1.6, "portal"], [2.6, "deep"]] as const)
    : kind === "ribbon" ? d.weigh([[4, "none"], [2, "gallery"], [1, "portal"]] as const) : kind === "hotel" ? d.weigh([[2, "none"], [2, "deep"], [1, "portal"]] as const) : kind === "flats" ? d.weigh([[2.4, "none"], [2, "loggia"]] as const) : NONE;
  const from = 1 + (what === "gallery" && o.shop && d.chance(0.4) ? 1 : 0), whole = kind === "flats" || d.chance(0.45);
  return {
    kind: from < n ? what : "none", d: what === "gallery" ? d.range(0.75, 1.15) : what === "loggia" ? d.range(1.05, 1.45) : what === "portal" ? d.range(0.32, 0.75) : d.range(0.38, 0.72), from,
    rail: what === "loggia" ? d.weigh([[3, "solid"], [2.4, "bars"], [1.6, "glass"]] as const) : d.weigh([[4, "rods"], [1.6, "glass"], [1.6, "solid"]] as const), part: whole ? 1 : d.range(0.36, 0.6), end: d.int(2) as 0 | 1,
    metal, edge: d.chance(0.5) ? pale : metal, frame: d.weigh([[2, look(d.pick([0xe4e2dc, 0xc9ccce, 0x3a3e42, 0x2c2e30, 0x8d9296, 0x7a6250]), layer.paint, 0.5)], [1.4, { ...o.accent }], [1.2, pale]] as const), leg: d.range(0.32, 0.62),
    stair: tall && (kind === "zakkyo" || kind === "office") && o.width > 11 && h < 40 && d.chance(0.34) ? d.int(2) as 0 | 1 : undefined, boxes: (tall || low) && kind === "zakkyo" && d.chance(Math.min(0.75, busy * 1.1)) ? d.range(0.5, 0.78) : 0, lamps: d.chance(0.45),
  };
}

const at = (f: Facet, u: number, w: number): Pt => [f.x + f.tx * u + f.nx * w, f.z + f.tz * u + f.nz * w];
const round = (x: number, y: number, r: number, n = 7): Rail => rail(Array.from({ length: n }, (_, i): Pt => { const a = -i / n * Math.PI * 2; return [x + Math.cos(a) * r, y + Math.sin(a) * r]; }), { closed: true });
const LIT = look(0xfff0d8, EMISSIVE, 0.35, 0.5), box = (x0: number, x1: number, y0: number, y1: number): Rail => rail([[x0, y1], [x1, y1], [x1, y0], [x0, y0]], { closed: true, radius: Math.min(0.006, (x1 - x0) * 0.3), tolerance: 0.002 });

/** A walk before the glass, at height `y`: a thin slab with its gutter, and what one holds on to. `paths` are the walls it runs along. */
export function gallery(b: Builder, s: Scheme, paths: { path: Rail; list: Facet[] }[], y: number, wall: Look) {
  const D = s.d, up = 1.1;
  for (const { path, list } of paths) {
    b.sweep(path, rail([[-0.02, 0.012], [D - 0.012, -0.006], [D, -0.018], [D, -0.23], [D - 0.05, -0.23], [D - 0.05, -0.15], [-0.02, -0.17]], { radius: i => i > 0 && i < 5 ? 0.006 : 0, tolerance: 0.002 }), k => k >= 2 && k <= 4 ? s.edge : { ...s.edge, layer: layer.concrete, rough: 220 }, { at: raise(y), caps: true });
    if (s.rail === "solid") { b.sweep(path, rail([[D - 0.09, 0], [D - 0.09, up], [D, up], [D, -0.02]], { radius: 0.01, tolerance: 0.002 }), { ...wall }, { at: raise(y), caps: true }); b.sweep(path, box(D - 0.12, D + 0.025, up, up + 0.05), ZINC, { at: raise(y), caps: true }); }
    else {
      b.sweep(path, round(D - 0.05, up, 0.024, 9), s.metal, { at: raise(y), caps: true });
      if (s.rail === "glass") b.sweep(path, box(D - 0.055, D - 0.043, 0.09, up - 0.05), look(0xa9bcc0, layer.paint, 0.12), { at: raise(y), caps: true }); else for (let i = 0; i < 5; i++) b.sweep(path, round(D - 0.05, 0.16 + i * 0.17, 0.009, 5), s.metal, { at: raise(y), caps: true });
      for (const f of list) if (!f.curved) { const n = Math.max(1, Math.round(f.w / 1.3)); for (let i = f.a0 > 0.2 ? 0 : 0; i <= n; i++) { const u = f.w * i / n, [x, z] = at(f, Math.min(f.w - 0.05, Math.max(0.05, u)), D - 0.05); b.beam([x, y - 0.02, z], [x, y + up, z], 0.022, 0.05, s.metal, 0.003); } }
    }
    if (s.lamps) for (const f of list) if (!f.curved) { const n = Math.max(1, Math.round(f.w / 3)); for (let i = 0; i < n; i++) b.slab([f.x, 0, f.z], f.tx, f.tz, f.w * (i + 0.5) / n - 0.06, f.w * (i + 0.5) / n + 0.06, y - 0.2, y - 0.155, D * 0.45 - 0.06, D * 0.45 + 0.06, LIT, { bevel: 0.004 }); }
  }
}

type Put = (piece: string, u: number, y: number, w: number, more?: { s?: number; sx?: number; sy?: number; sz?: number; tint?: number }) => void;
type Hole = { u0: number; u1: number; y0: number; y1: number; depth: number; own?: boolean; back?: Look };
/** A balcony set into the front, between `a` and `e`: its doors stand at the back of it. */
export function loggia(b: Builder, s: Scheme, f: Facet, a: number, e: number, y: number, h: number, o: { openings: Hole[]; put: Put; wall: Look; frame: number; pipe: number; flats: boolean; parapet: boolean; d: Dice }) {
  const D = s.d, y0 = y + 0.07, y1 = y + h - 0.34, W = e - a, n = Math.max(1, Math.round(W / (o.flats ? 5.6 : 2.7))), bay = W / n, { put, d } = o, dark = o.wall.tint.map(v => v * 0.86 + 8) as [number, number, number], O: V3 = [f.x, 0, f.z];
  o.openings.push({ u0: a, u1: e, y0, y1, depth: D, own: true, back: { ...o.wall, layer: layer.lithin, rough: 230, tint: dark, cavity: 90 } });
  const [dw, dh] = kit["win.sweep"].size!, sy = Math.min(1.12, (y1 - y0 - 0.22) / dh);
  for (let i = 0; i < n; i++) {
    const u = a + (i + 0.5) * bay, doors = o.flats && bay > 4.4 ? 2 : 1;
    for (let j = 0; j < doors; j++) { const w = Math.min(dw * 1.12, bay / doors - 0.5); if (w > 0.8) put("win.sweep", u + (doors > 1 ? (j - 0.5) * bay * 0.48 : bay > 2.4 ? -0.18 : 0), y0 + 0.02, -D + 0.075, { sx: w / dw, sy, tint: o.frame }); }
    if (i) { if (o.flats) put("balcony.partition", a + i * bay, y0, -D + 0.02, { sy: Math.min(1.25, (y1 - y0) / 1.95), sz: (D - 0.12) / 0.95, tint: o.frame }); put("pipe.down", a + i * bay + 0.12, y, -D + 0.04, { sy: h / 3, tint: o.pipe }); }
    if (d.chance(o.flats ? 0.7 : 0.6)) put("ac.small", u + bay / 2 - 0.55, y0 + 0.005, -D + 0.03);
    if (o.flats && d.chance(0.25)) put("balcony.laundry", u, y0, -D + 0.1, { tint: d.pick([0x4a6a94, 0xa84a4a, 0xd9c9a0, 0x6f8f78, 0x2f3340]), sy: Math.min(1, (y1 - y0 - 0.1) / 2.45), sx: Math.min(1, (bay - 0.3) / 2.4) });
    if (d.chance(0.2)) put("prop.pot", u - bay * 0.32, y0, -0.36, { s: 0.8, tint: d.pick([0x8a4a33, 0x5b5a58, 0xb9b2a4]) });
    if (s.lamps) b.slab(O, f.tx, f.tz, u - 0.07, u + 0.07, y1 - 0.05, y1 + 0.01, -D * 0.5 - 0.07, -D * 0.5 + 0.07, LIT, { bevel: 0.004 });
  }
  // A band that runs across stands for the parapet; there it is only made higher.
  if (o.parapet) { const [x0, z0] = at(f, a, 0.02), [x1, z1] = at(f, e, 0.02); b.bar([[x0, y + 1.08, z0], [x1, y + 1.08, z1]], 0.022, s.metal, 8); return; }
  if (s.rail === "solid") { b.slab(O, f.tx, f.tz, a - 0.02, e + 0.02, y0 - 0.02, y + 1.08, -0.13, -0.012, o.wall, { bevel: 0.006 }); b.slab(O, f.tx, f.tz, a, e, y + 1.075, y + 1.125, -0.16, 0.022, ZINC, { bevel: 0.01 }); return; }
  const piece = s.rail === "glass" ? "balcony.panel" : "balcony.bars", m = Math.max(1, Math.round(W / 1.8)), sx = W / (m * 1.8); for (let i = 0; i < m; i++) put(piece, a + (i + 0.5) * 1.8 * sx, y0 - 0.02, -0.07, { sx, tint: s.rail === "glass" ? 0xb9c6c8 : (t => t[0] << 16 | t[1] << 8 | t[2])(s.metal.tint) });
}
/** The width of an open stair with its walls. */
export const STAIR = 3.5;
/** A stair of steel in a recess from the first floor to the roof. */
export function stairwell(s: Scheme, a: number, levels: number[], top: number, o: { openings: Hole[]; put: Put; wall: Look; frame: number }) {
  const D = 1.62, y0 = levels[1] + 0.05, y1 = top - 0.45, t = s.metal.tint, tint = t[0] << 16 | t[1] << 8 | t[2]; if (y1 - y0 < 5) return;
  o.openings.push({ u0: a, u1: a + STAIR, y0, y1, depth: D, own: true, back: { ...o.wall, layer: layer.concrete, rough: 230, tint: o.wall.tint.map(v => v * 0.7) as [number, number, number], cavity: 110 } });
  for (let k = 1; k + 1 < levels.length; k++) { const h = levels[k + 1] - levels[k]; if (levels[k + 1] > y1 + 0.2) break; o.put("stair.steel", a + STAIR / 2, levels[k] + 0.06, -D + 0.06, { sx: (STAIR - 0.16) / 3.54, sy: h / 3, sz: 0.94, tint }); }
}
/** A frame round all of the front, from the first floor to over the roof. Its room must be free: `free(u0, u1)`. */
export function portal(b: Builder, s: Scheme, f: Facet, u0: number, u1: number, y0: number, y1: number, free: (u0: number, u1: number) => boolean): boolean {
  const W = Math.min(s.leg, (u1 - u0) * 0.09); if (u1 - u0 < 3.6 || y1 - y0 < 2.6 || !free(u0, u0 + W) || !free(u1 - W, u1)) return false;
  const e = 0.008, ring = rail([[u0 + W, y0 + W * 0.8], [u0 + W, y1 - W], [u1 - W, y1 - W], [u1 - W, y0 + W * 0.8]], { closed: true });
  // Two steps, so that it throws a line of shade on itself; its joints are where the plates end.
  b.sweep(ring, rail([[0, -0.02], [0, s.d - 0.07], [W * 0.38, s.d - 0.07], [W * 0.38, s.d], [W, s.d], [W, -0.02]], { radius: i => i > 0 && i < 5 ? e : 0 }), s.frame, { at: { o: [f.x, 0, f.z], x: [f.tx, 0, f.tz], y: [0, 1, 0], z: [f.nx, 0, f.nz] } });
  const O: V3 = [f.x, 0, f.z], cut = (a: number, c: number, y: number, v: number) => b.slab(O, f.tx, f.tz, a, c, y, v, s.d - 0.02, s.d + 0.0015, JOINT, { bevel: 0, skip: "b" }), n = Math.max(1, Math.round((y1 - y0) / 1.9)), m = Math.max(1, Math.round((u1 - u0) / 1.7)); for (let i = 1; i < n; i++) { const y = y0 + (y1 - y0 - W) * i / n; for (const a of [u0, u1 - W * 0.62]) cut(a - 0.0015, a + W * 0.62 + 0.0015, y - 0.006, y + 0.006); } for (let i = 1; i < m; i++) { const u = u0 + (u1 - u0) * i / m; cut(u - 0.006, u + 0.006, y1 - W * 0.62 - 0.0015, y1 + 0.0015); }
  return true;
}
const JOINT = look(0x1c1c1d, layer.paint, 0.9);
/** A lit box over the windows of each floor, with who is there: all of one width and one height, as whoever lets the house wants it. */
export function boxes(b: Builder, s: Scheme, f: Facet, u0: number, u1: number, levels: number[], out: (k: number) => number, taken: [number, number, number, number][], d: Dice) {
  const W0 = u1 - u0, w = Math.min(W0 - 0.3, W0 * d.pick([0.46, 0.62, 0.9, 0.9])), end = d.int(3), u = end === 0 ? u0 + 0.12 + w / 2 : end === 1 ? (u0 + u1) / 2 : u1 - 0.12 - w / 2, form = formFor(d), same = d.chance(0.35) ? colours(d) : undefined, H = s.boxes; if (w < 1.4) return;
  for (let k = 1; k + 1 < levels.length && k < 9; k++) {
    const v = levels[k] + 0.21; if (d.chance(0.12) || taken.some(g => g[0] < u + w / 2 && g[1] > u - w / 2 && g[2] < v + H / 2 && g[3] > v - H / 2)) continue;
    const text = name(d), o = out(k), long = [...text].length; board(b, { o: [f.x + f.nx * o, 0, f.z + f.nz * o], tx: f.tx, tz: f.tz, nx: f.nx, nz: f.nz }, u, v, w, H, 0.14, text, same ?? colours(d), fontFor(text, d), false, long < 3 && form === "pill" ? "box" : form); taken.push([u - w / 2 - 0.03, u + w / 2 + 0.03, v - H / 2 - 0.03, v + H / 2 + 0.03]);
  }
}

// ---- towers

/** What a tower has besides its glass: strong ribs and belts, bands of wall for its lifts, another skin above, a crown of louvres. */
export type Skin = { ribs?: { every: number; d: number; w: number; to: number }; belts?: { every: number; d: number; h: number }; look: Look; /** A band of wall on faces wider than 14 m: how much of them, where its middle is. */ core?: { share: number; at: number; turned: 0 | 1; slits: boolean }; /** The floor from which the glass is of the other kind. */ split: number; upper: string; crown: number; screen: Look };
export function skinned(kind: string, h: number, storeys: number, wall: Look, window: string, d: Dice): Skin | undefined {
  if (h < 44 || storeys < 9 || !(kind === "tower" || kind === "glass")) return undefined;
  const light = wall.tint.reduce((a, v) => a + v, 0) / 3 > 120, m = d.weigh([[2, look(d.pick([0xe2e1dc, 0xcfd2d3, 0xd9d3c6]), layer.paint, 0.5)], [1.4, look(d.pick([0x8f979b, 0x777f84, 0xa39b8c]), layer.metal, 0.45, 0.55)], [light ? 0.6 : 1.4, look(d.pick([0x3a3f43, 0x5a4a3e, 0x2e3236]), layer.paint, 0.45)]] as const), how = d.weigh([[2, "ribs"], [1.6, "belts"], [2.2, "both"], [0.5, "none"]] as const), deep = d.range(0.45, 1.05), split = d.chance(0.7) ? Math.round(storeys * d.range(0.3, 0.72)) : 999;
  return {
    ribs: how === "ribs" || how === "both" ? { every: d.pick([4.5, 6, 6, 9]), d: deep, w: d.range(0.3, 0.75), to: how === "ribs" && d.chance(0.4) ? split : 999 } : undefined, belts: how === "belts" || how === "both" ? { every: how === "both" ? 3 + d.int(4) : 1 + d.int(4), d: how === "both" ? deep : deep * 0.8, h: d.range(0.3, 0.5) } : undefined, look: m,
    core: d.chance(0.62) ? { share: d.range(0.16, 0.3), at: d.pick([0.14, 0.5, 0.86, 0.3]), turned: d.int(2) as 0 | 1, slits: d.chance(0.6) } : undefined, split, upper: window === "win.fin" ? "win.curtain" : "win.fin", crown: d.chance(0.8) ? d.range(3.2, 7.5) : 0, screen: look(d.pick([0x9aa1a5, 0xc9cccd, 0x6b7175, 0x4a4f53]), layer.metal, 0.5, 0.4),
  };
}
/** Where a face's band of wall is, along it. */
export const coreOf = (s: Skin | undefined, f: Facet): [number, number] | undefined => { if (!s?.core || f.curved || f.w < 14 || (Math.abs(f.nx) > Math.abs(f.nz) ? 1 : 0) !== s.core.turned) return undefined; const w = Math.min(9, f.w * s.core.share), c = Math.min(f.w - w / 2 - 0.4, Math.max(w / 2 + 0.4, f.w * s.core.at)); return [c - w / 2, c + w / 2]; };
/** The strong lines of a tower on one of its faces. `span`: from where to where the face goes at a height; `rise`: how high a line there may go. */
export function strong(b: Builder, s: Skin, f: Facet, levels: number[], y0: number, y1: number, span: (y0: number, y1: number) => [number, number], rise: (u: number, y0: number, y1: number) => number, top: boolean) {
  const O: V3 = [f.x, 0, f.z], band = coreOf(s, f), over = (d: number) => [f.a0 > 0.3 ? d * Math.tan(f.a0) : 0, f.a1 > 0.3 ? d * Math.tan(f.a1) : 0];
  if (s.ribs) { const { every, d, w, to } = s.ribs, n = Math.max(1, Math.round(f.w / every)), high = Math.min(y1, levels[Math.min(levels.length - 1, to)] ?? y1); for (let i = 0; i <= n; i++) { const u = Math.min(f.w - w / 2 - 0.02, Math.max(w / 2 + 0.02, f.w * i / n)); if (band && u > band[0] - 0.2 && u < band[1] + 0.2) continue; const t = rise(u, y0, high); if (t - y0 > 4) b.slab(O, f.tx, f.tz, u - w / 2, u + w / 2, y0, t, -0.02, d, s.look, { bevel: 0.015, skip: "b" }); } }
  if (s.belts) { const { every, d, h } = s.belts, [p, q] = over(d); for (let k = 2; k < levels.length; k += every) { const y = levels[k]; if (y < y0 + 2 || y > y1 - 1) continue; const [a, e] = span(y - h, y + h); if (e - a > 2) b.slab(O, f.tx, f.tz, a - (a < 0.1 ? p : 0), e + (e > f.w - 0.1 ? q : 0), y - h, y + h, -0.02, d, s.look, { bevel: 0.015, skip: "b" }); } }
  if (s.crown && top) {
    const [a, e] = span(y1 - 1, y1 - 0.2); if (e - a < 5) return; const r = y1 + 0.9, H = s.crown, m = Math.max(2, Math.round((e - a) / 3)), n = Math.round(H / 0.42);
    for (let i = 0; i <= m; i++) { const u = Math.min(e - 0.1, Math.max(a + 0.1, a + (e - a) * i / m)); b.slab(O, f.tx, f.tz, u - 0.09, u + 0.09, r - 1, r + H, -0.62, -0.3, s.screen, { bevel: 0.01, skip: "d" }); }
    for (let j = 0; j < n; j++) { const y = r + (j + 0.4) * H / n; b.slab(O, f.tx, f.tz, a + 0.02, e - 0.02, y - 0.13, y + 0.13, -0.3, -0.24, s.screen, { bevel: 0.006, skip: "" }); }
    b.slab(O, f.tx, f.tz, a, e, r + H, r + H + 0.16, -0.66, -0.2, s.look, { bevel: 0.012 }); for (const u of [a + 0.3, e - 0.3]) b.slab(O, f.tx, f.tz, u - 0.14, u + 0.14, r + H + 0.16, r + H + 0.5, -0.56, -0.28, look(0xff3a22, EMISSIVE, 0.35, 0.5), { bevel: 0.02 });
  }
}
