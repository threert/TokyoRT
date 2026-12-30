// What a front wears over its bones: panels in relief between the windows and on the bands, frames round the windows, friezes and
// scrolls under the cornice, pilasters, cut stones at the corners, small iron balconies, screens before whole floors, letters on the
// panes. A building gets one suit of these by its use, its wall and the dice; every part finds its places from the openings.
import { rail } from "@threert/sculpt";
import { kit } from "../kit/index.ts";
import { layer } from "../layers.ts";
import { look, type Builder, type Frame, type Look, type V3 } from "./build.ts";
import { Dice, type Building, type City, type Sign } from "./data.ts";
import type { Facet, Pt } from "./mass.ts";
import { colours, fontFor, name, poster } from "./signs.ts";
import { dripEdges } from "./frontage.ts";
import { cowl } from "./steel.ts";
import { write } from "./text.ts";

export type Suit = "plain" | "modern" | "classic" | "screened" | "framed";
export type Dress = {
  suit: Suit; /** Panels between the windows, and where there are none. */ spandrel?: string; blind: string; /** Of the panels, of carved stone, of metal. */ tint: number; stone: Look; metal: number;
  surround: "none" | "flat" | "moulded" | "box"; hood: boolean; frieze?: string; brackets: boolean; quoins: boolean; pilasters: boolean; iron: boolean; arches: boolean;
  screen?: { piece: string; /** Share of the front, at which end, from which floor. */ share: number; end: 0 | 1 | 2; from: number; tint: number }; letters: boolean; flags: boolean;
};
const STONE = ["relief.rib", "relief.flute", "relief.block", "relief.rib", "relief.kikko"], /* Patterns are what one notices first when they come back: most walls have ribs, folds and blocks. */ RICH = ["relief.coffer", "relief.block", "relief.coffer", "relief.flute", "relief.coffer", "relief.flute", "relief.fan"], METAL = ["relief.fold", "relief.rib", "relief.fold", "relief.flute", "relief.fold", "relief.rib", "relief.fold", "relief.diamond", "relief.asanoha", "relief.seigaiha"];
const METALS = [0xb9bdc0, 0xd8d4c8, 0x8c7a5c, 0xa99878, 0x4a4d50, 0x35383b, 0x7f9488, 0x9a6a4c, 0xe4e2dc];
const hex = (t: readonly number[], k = 1) => { const c = (v: number) => Math.min(245, Math.max(10, Math.round(v * k))); return c(t[0]) << 16 | c(t[1]) << 8 | c(t[2]); };

/** Which suit a building has. `tall`: neither a house nor a hall. */
export function dressed(kind: string, order: string, wall: Look, h: number, storeys: number, busy: number, d: Dice): Dress {
  const light = (wall.tint[0] + wall.tint[1] + wall.tint[2]) / 3, stony = ([layer.granite, layer.concrete, layer.lithin, layer.plaster, layer.brick, layer.tile45x95, layer.tile45, layer.tileNicho, layer.tileBorder] as number[]).includes(wall.layer);
  const suit: Suit = kind === "house" || kind === "hall" || kind === "glass" || kind === "tower" || storeys < 2 ? "plain" : kind === "flats" ? d.weigh([[5, "plain"], [2, "modern"], [2, "framed"]] as const)
    : order === "bands" ? d.weigh([[1, "plain"], [6, "modern"], [1.6, "screened"]] as const) : d.weigh([[0.7, "plain"], [3.2, "modern"], [stony && h < 34 ? 1.2 : 0.2, "classic"], [busy > 0.3 ? 2 : 1, "screened"], [2.2, "framed"]] as const);
  const classic = suit === "classic", metal = d.pick(METALS), cast = !classic && (wall.layer === layer.paint || wall.layer === layer.metal || d.chance(0.45)), k = d.pick([0.82, 0.9, 1.08, 1.16]), tint = cast ? d.chance(0.55) ? metal : hex(wall.tint, k) : hex(wall.tint, light > 200 ? Math.min(k, 0.95) : k);
  const bare = !classic && order === "bands" && d.chance(0.6), pick = () => classic ? d.pick(RICH) : cast ? d.pick(METAL) : d.pick(STONE), spandrel = suit === "plain" || bare ? undefined : suit === "framed" && d.chance(0.5) ? undefined : pick(), blind = pick();
  const pale = classic && d.chance(0.6) ? look(d.pick([0xd8d0bf, 0xcfc8ba, 0xe0dacb, 0xbdb4a4]), layer.granite, 0.66) : { ...wall, layer: layer.granite, rough: 168, tint: wall.tint.map(v => Math.min(240, v * (light > 190 ? 0.96 : 1.12))) as [number, number, number] };
  const surround = classic ? d.weigh([[3, "moulded"], [1, "flat"]] as const) : suit === "framed" ? d.weigh([[3, "box"], [1.4, "flat"]] as const) : suit === "modern" || suit === "screened" ? d.weigh([[2, "none"], [1.4, "box"], [1.4, "flat"]] as const) : "none";
  return {
    suit, spandrel, blind, tint: classic ? hex(pale.tint, 0.97) : tint, stone: pale, metal, surround: order === "wall" ? surround : "none", hood: classic && d.chance(0.6), frieze: classic ? d.pick(["frieze.dentil", "frieze.leaf", "frieze.key", "frieze.dentil"]) : suit === "modern" && !cast && d.chance(0.2) ? "frieze.key" : undefined,
    brackets: classic && d.chance(0.5), quoins: classic && d.chance(0.25), pilasters: classic && d.chance(0.55), iron: classic && d.chance(0.6), arches: classic && order === "wall" && storeys > 2 && d.chance(0.5),
    screen: suit === "screened" && storeys > 2 ? { piece: d.pick(["screen.louvre", "screen.slat", "screen.mesh", "screen.shippo", "screen.louvre", "screen.slat"]), share: d.pick([0.34, 0.5, 0.62, 1]), end: d.int(3) as 0 | 1 | 2, from: d.chance(0.7) ? 1 : 2, tint: d.chance(0.6) ? metal : hex(wall.tint, k) } : undefined,
    letters: busy > 0.12 && (kind === "zakkyo" || kind === "office" || kind === "ribbon"), flags: busy > 0.3 && d.chance(0.22),
  };
}
const crowds = new WeakMap<City, Map<number, number>>();
/** How much trade there is round a building, 0 to 1: the boards that the survey has within fifty metres. */
export function trade(city: City, q: Building): number {
  let m = crowds.get(city); if (!m) crowds.set(city, m = new Map()); let v = m.get(q.id); if (v !== undefined) return v;
  let n = 0; const R = 50; for (const t of city.around(q.x - R, q.z - R, q.x + R, q.z + R)) for (const s of t.signs) if (Math.abs(s.x - q.x) < R && Math.abs(s.z - q.z) < R) n++; if (m.size > 200000) m.clear(); m.set(q.id, v = Math.min(1, n / 40)); return v;
}
/** The boards of the survey that hang on a wall: along, height. */
export function hungOn(city: City, f: Facet): [number, number, number, number][] {
  const out: [number, number, number, number][] = [], M = 3, xs = [f.x, f.x + f.tx * f.w], zs = [f.z, f.z + f.tz * f.w];
  for (const t of city.around(Math.min(...xs) - M, Math.min(...zs) - M, Math.max(...xs) + M, Math.max(...zs) + M)) for (const s of t.signs as Sign[]) { const dx = s.x - f.x, dz = s.z - f.z, o = dx * f.nx + dz * f.nz, u = dx * f.tx + dz * f.tz, w = s.style === 1 ? 0.35 : s.w; if (Math.abs(o) < 1.1 && u > -w && u < f.w + w) out.push([u - w / 2 - 0.05, u + w / 2 + 0.05, s.y - s.h / 2 - 0.05, s.y + s.h / 2 + 0.05]); }
  return out;
}

export type Pane = { u0: number; u1: number; y0: number; y1: number; k: number; /** How far behind the front of its frame something lies that sticks on the glass. */ z?: number };
/** A front as its suit needs it. */
export type Front = { f: Facet; panes: Pane[]; /** Between which walls columns can stand. */ columns: number[]; /** What is open, whatever closes it. */ openings: { u0: number; u1: number; y0: number; y1: number }[]; levels: number[]; /** First height above the base, height of the wall, top of its edge. */ low: number; high: number; top: number; /** The room between its corners. */ from: number; to: number; clear: (u0: number, u1: number, y0: number, y1: number) => boolean; turn: number; /** What already hangs there. */ used: [number, number, number, number][]; /** What lies flat on the wall, so that nothing else can. */ decor?: [number, number, number, number][] };

const put = (b: Builder, F: Front, piece: string, u: number, y: number, w: number, o: Parameters<Builder["put"]>[5] = {}, turn = 0) => b.put(piece, F.f.x + F.f.tx * u + F.f.nx * w, y, F.f.z + F.f.tz * u + F.f.nz * w, F.turn + turn, o);
/** As many tiles of a part as go into a rectangle of a wall, each nearly in its own shape. */
export function tiles(b: Builder, F: Front, piece: string, u0: number, u1: number, y0: number, y1: number, w: number, tint: number, { size = 1, slim = 0.62 } = {}): number {
  const [pw, ph] = kit[piece].size!, W = u1 - u0, H = y1 - y0; if (W < 0.22 || H < 0.16) return 0;
  const n = Math.max(1, Math.round(H / ph / size)), sy = H / (n * ph), m = Math.max(1, Math.round(W / pw / Math.max(slim, sy))), sx = W / (m * pw), sz = Math.min(1, 0.55 + 0.45 * Math.min(sx, sy) * 1.4); let count = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const a = u0 + i * pw * sx, c = y0 + j * ph * sy; if (F.clear(a + 0.03, a + pw * sx - 0.03, c + 0.03, c + ph * sy - 0.03)) { put(b, F, piece, a + pw * sx / 2, c, w, { sx, sy, sz, tint }); count++; F.used.push([a, a + pw * sx, c, c + ph * sy]); F.decor?.push([a, a + pw * sx, c, c + ph * sy]); } }
  return count;
}
const planeOf = (f: Facet): Frame => ({ o: [f.x, 0, f.z], x: [f.tx, 0, f.tz], y: [0, 1, 0], z: [f.nx, 0, f.nz] });
const BOX = (d: number, w: number) => rail([[0, -0.03], [0, d], [w, d], [w, -0.01]], { radius: i => i === 1 || i === 2 ? 0.006 : 0 }), FLAT = rail([[0, -0.02], [0, 0.045], [0.13, 0.045], [0.13, -0.01]], { radius: i => i === 1 || i === 2 ? 0.01 : 0 });
const MOULDED = rail([[0, -0.02], [0, 0.03], [0.022, 0.045], [0.05, 0.045], [0.06, 0.028], [0.105, 0.04], [0.12, 0.075], [0.16, 0.075], [0.16, -0.01]], { radius: i => i > 0 && i < 8 ? 0.006 : 0, tolerance: 0.002 }), HOOD = rail([[-0.02, 0.17], [0.2, 0.13], [0.2, 0.075], [0.15, 0.05], [0.1, 0.0], [0.05, -0.03], [-0.02, -0.04]], { radius: i => i > 0 && i < 6 ? 0.012 : 0, tolerance: 0.002 });
/** What goes round a window. */
export function surround(b: Builder, f: Facet, d: Dress, p: Pane, sill: boolean) {
  if (d.surround === "none") return; const at = planeOf(f), box = d.surround === "box", ring: Pt[] = [[p.u0, p.y0], [p.u0, p.y1], [p.u1, p.y1], [p.u1, p.y0]], m: Look = box ? look(d.metal, layer.paint, 0.42) : d.stone;
  if (box) { b.sweep(rail(ring, { closed: true }), BOX(0.16 + (d.metal % 5) * 0.035, 0.045), m, { at }); return; }
  b.sweep(rail(ring, { closed: !sill }), d.surround === "flat" ? FLAT : MOULDED, m, { at });
  if (d.hood) { const e = 0.24, P = (u: number): Pt => [f.x + f.tx * u, f.z + f.tz * u]; b.sweep(rail([P(p.u0 - e), P(p.u1 + e)]), HOOD, m, { at: { o: [0, p.y1 + 0.2, 0], x: [1, 0, 0], y: [0, 0, 1], z: [0, 1, 0] }, caps: true }); }
}

/** Puts the suit on. */
export function adorn(b: Builder, F: Front, d: Dress, o: { order: string; band: { d: number }; pier: { w: number; d: number }; sill: number; head: number; street: boolean; front: boolean; core: boolean; cornice: number; seed: Dice; /** Metres that something stands out before the wall. */ out?: number }) {
  const { f, panes, levels } = F, n = levels.length - 1, seen = f.street > 0.35 || f.gap > 5 || !!f.curved; if (!seen || d.suit === "plain" && !o.core) return;
  const frame = d.surround === "moulded" ? 0.17 : d.surround === "flat" ? 0.14 : d.surround === "box" ? 0.07 : 0, bend = (a: number, w: number) => w * Math.tan(Math.max(0, a));
  if (o.core) {
    // Stairs and lifts: panels from top to bottom beside the slit of windows, and between them.
    if (f.street < 0.5 || F.to - F.from < 0.9) return; const cut = F.openings.filter(p => p.y1 > F.low), a = Math.min(F.to, ...cut.map(p => p.u0)) - 0.1, c = Math.max(F.from, ...cut.map(p => p.u1)) + 0.1, y0 = F.low, y1 = F.high - 0.2;
    if (!cut.length) { tiles(b, F, d.blind, F.from + 0.06, F.to - 0.06, y0, y1, 0, d.tint); return; }
    if (a - F.from > 0.3) tiles(b, F, d.blind, F.from + 0.06, a, y0, y1, 0, d.tint, { slim: 0.4 }); if (F.to - c > 0.3) tiles(b, F, d.blind, c, F.to - 0.06, y0, y1, 0, d.tint, { slim: 0.4 }); return;
  }
  // Between the windows of one storey and those of the next.
  if (d.spandrel) {
    if (o.order === "bands") { const w = o.band.d - 0.004; for (let k = 1; k < n; k++) { const y0 = levels[k] - o.head + 0.09, y1 = levels[k] + o.sill - 0.09; if (y0 < f.y0 + 1 || y1 > f.y1 - 0.4 || levels[k] < F.low - 0.4) continue; const a = f.curved ? -bend(f.a0, w) + 0.004 : F.from - 0.06, c = f.curved ? f.w + bend(f.a1, w) - 0.004 : F.to + 0.06; tiles(b, F, d.spandrel, a, c, y0, y1, w, d.tint); } }
    else {
      const up = new Map<string, Pane>(); for (const p of panes) up.set(`${p.k}|${Math.round((p.u0 + p.u1) * 2)}`, p);
      for (const p of panes) {
        const q = up.get(`${p.k + 1}|${Math.round((p.u0 + p.u1) * 2)}`), y = levels[p.k + 1]; if (p.y0 < F.low - 0.2 && p.k === 0) continue; if (q && Math.abs(q.u0 - p.u0) > 0.2) continue;
        if (o.order === "grid") { if (q) tiles(b, F, d.spandrel, p.u0, p.u1, y + 0.33, q.y0 - 0.05, 0, d.tint, { slim: 0.8 }); }
        else { const y0 = p.y1 + (d.hood ? 0.42 : frame + 0.06), y1 = q ? q.y0 - (d.surround === "box" ? 0.1 : 0.13) : 0; if (q && y1 - y0 > 0.35) tiles(b, F, d.spandrel, p.u0 - frame * 0.8, p.u1 + frame * 0.8, y0, y1, 0, d.tint); }
      }
    }
  }
  if (d.suit === "classic") {
    const edge = F.top - (o.cornice ? 0.37 : 0.08), a = F.from - 0.08, c = F.to + 0.08; let under = edge;
    // The frieze under the cornice, and scrolls that carry it.
    if (d.frieze && !f.curved) { const s = 1.15; tiles(b, F, d.frieze, a, c, edge - 0.3 * s, edge, 0.004, hex(d.stone.tint), { size: s }); under = edge - 0.3 * s; if (d.brackets && c - a > 2) { const m = Math.max(1, Math.round((c - a) / 1.5)); for (let i = 0; i <= m; i++) { const u = a + 0.16 + (c - a - 0.32) * i / m; if (F.clear(u - 0.1, u + 0.1, edge - 0.45, edge - 0.05)) put(b, F, "orn.bracket", u, edge - 0.455, 0, { s: 1, sz: Math.max(0.6, o.cornice / 0.36), tint: hex(d.stone.tint) }); } } if (F.low - levels[1] < 0.8 && o.order === "wall" && levels.length > 3) tiles(b, F, d.frieze, a, c, levels[1] + 0.16, levels[1] + 0.46, 0.004, hex(d.stone.tint)); }
    if (d.pilasters && !f.curved && F.columns.length > 1) {
      const w = o.order === "grid" ? o.pier.w : 0.42, sx = w / 0.5, sz = o.order === "grid" ? (o.pier.d + 0.02) / 0.1 : 1, y0 = F.low + (o.order === "wall" ? 0.2 : 0), y1 = under, H = y1 - y0 - 0.9 * sx; if (H > 2.5) for (const u of F.columns) {
        if (u - w / 2 < F.from - 0.35 || u + w / 2 > F.to + 0.35 || !F.clear(u - w / 2, u + w / 2, y0 + 0.1, y1 - 0.1)) continue; const t = hex(d.stone.tint), m = Math.max(1, Math.round(H)), sy = H / m;
        put(b, F, "pilaster.base", u, y0, 0, { sx, sy: sx, sz: Math.max(1, sz * 0.9), tint: t }); for (let i = 0; i < m; i++) put(b, F, "pilaster.shaft", u, y0 + 0.4 * sx + i * sy, 0, { sx, sy, sz, tint: t }); put(b, F, "pilaster.cap", u, y1 - 0.5 * sx, 0, { sx, sy: sx, sz: Math.max(1, sz * 0.9), tint: t });
      }
    }
    // Cut stones where the walls turn.
    if (d.quoins && !f.curved && !f.outline) { const y0 = F.low, y1 = under - 0.05, m = Math.max(1, Math.round((y1 - y0) / 0.8)), sy = (y1 - y0) / m / 0.8, t = hex(d.stone.tint); for (const [turned, u, piece] of [[f.a0, f.r0 * Math.tan(Math.abs(f.a0)), "quoin.l"], [f.a1, f.w - f.r1 * Math.tan(Math.abs(f.a1)), "quoin.r"]] as const) if (turned > 0.55 && f.w > 3) for (let i = 0; i < m; i++) if (F.clear(piece === "quoin.l" ? u + 0.02 : u - 0.36, piece === "quoin.l" ? u + 0.36 : u - 0.02, y0 + i * 0.8 * sy + 0.05, y0 + (i + 1) * 0.8 * sy - 0.05)) put(b, F, piece, u, y0 + i * 0.8 * sy, 0, { sy, tint: t }); }
    // Iron before some windows: on a slab that two scrolls carry.
    if (d.iron && o.street) for (const p of panes) if (p.k === 2 || (p.k === n - 1 && n > 4)) {
      const w = p.u1 - p.u0 + 0.36, u = (p.u0 + p.u1) / 2, D = 0.36, y = p.y0 - 0.12, m = Math.max(1, Math.round(w / 1.2)), sx = w / (m * 1.2), t = hex(d.stone.tint), g: V3 = [f.x, 0, f.z]; if (!F.clear(p.u0 - 0.18, p.u1 + 0.18, y - 0.1, y + 0.05) || w > 5) continue;
      b.slab(g, f.tx, f.tz, u - w / 2 - 0.05, u + w / 2 + 0.05, y - 0.1, y, -0.02, D + 0.06, d.stone, { bevel: 0.015, skip: "b" }); for (let i = 0; i < m; i++) put(b, F, "balcony.iron", u - w / 2 + (i + 0.5) * 1.2 * sx, y, D, { sx, sy: 0.82, tint: 0x1b1c1e }); for (const e of [-1, 1]) { put(b, F, "balcony.iron", u + e * w / 2, y, D / 2, { sx: D / 1.2, sy: 0.82, tint: 0x1b1c1e }, Math.PI / 2); put(b, F, "orn.bracket", u + e * (w / 2 - 0.16), y - 0.1 - 0.46 * 0.7, 0, { s: 0.7, tint: t }); }
    }
    if (d.surround === "moulded" && o.order === "wall") for (const p of panes) if (p.k > 0 && !d.hood && p.u1 - p.u0 > 0.7) put(b, F, "orn.key", (p.u0 + p.u1) / 2, p.y1 - 0.01, 0.01, { s: 0.52, tint: hex(d.stone.tint) });
  }
  if (d.screen && o.front && !f.curved && F.to - F.from > 3.4) {
    const { piece, share, end, from, tint } = d.screen, [pw, ph] = kit[piece].size!, W = F.to - F.from - 0.5, m = Math.max(2, Math.round(W * share / pw)), w = Math.min(W, m * pw), a = F.from + 0.25 + (end === 0 ? 0 : end === 1 ? (W - w) / 2 : W - w), y0 = levels[from] + 0.25, y1 = F.high - 0.3, k = Math.max(1, Math.round((y1 - y0) / ph)), out = o.out ?? (o.order === "bands" ? o.band.d : o.order === "grid" ? o.pier.d : 0.02);
    if (y1 - y0 > 3) { const sx = w / (m * pw), sy = (y1 - y0) / (k * ph); for (let j = 0; j < k; j++) for (let i = 0; i < m; i++) { const u = a + i * pw * sx, y = y0 + j * ph * sy; if (F.clear(u + 0.02, u + pw * sx - 0.02, y + 0.02, y + ph * sy - 0.02)) { put(b, F, piece, u + pw * sx / 2, y, out, { sx, sy, tint }); F.used.push([u, u + pw * sx, y, y + ph * sy]); } } }
  }
}

/** The largest rectangles of a wall that nothing is on, at most `most` of them, in metres along and up. */
export function bare(F: Front, most: number, low: number): [number, number, number, number][] {
  const C = 0.4, u0 = F.from, y0 = low, n = Math.floor((F.to - F.from) / C), m = Math.floor((F.high - 0.45 - y0) / C), out: [number, number, number, number][] = []; if (n < 3 || m < 4 || n * m > 20000) return out;
  const open = new Uint8Array(n * m), hit = (r: readonly number[]) => { const i0 = Math.max(0, Math.floor((r[0] - 0.08 - u0) / C)), i1 = Math.min(n - 1, Math.floor((r[1] + 0.08 - u0) / C)), j0 = Math.max(0, Math.floor((r[2] - 0.08 - y0) / C)), j1 = Math.min(m - 1, Math.floor((r[3] + 0.08 - y0) / C)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) open[j * n + i] = 0; };
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) open[j * n + i] = +F.clear(u0 + i * C, u0 + (i + 1) * C, y0 + j * C, y0 + (j + 1) * C); for (const r of F.used) hit(r); for (const p of F.openings) hit([p.u0, p.u1, p.y0, p.y1]);
  for (let k = 0; k < most; k++) {
    // Heights of free cells below each row, and the widest box under each: a stack does it in one pass.
    const up = new Int32Array(n + 1); let best = 0, at: [number, number, number, number] | undefined;
    for (let j = 0; j < m; j++) { for (let i = 0; i < n; i++) up[i] = open[j * n + i] ? up[i] + 1 : 0; up[n] = 0; const st: number[] = []; for (let i = 0; i <= n; i++) { while (st.length && up[st[st.length - 1]] >= up[i]) { const h = up[st.pop()!], l = st.length ? st[st.length - 1] + 1 : 0, w = i - l, s = Math.min(w * C, 7) * Math.min(h * C, 12); if (w * C >= 1.2 && h * C >= 1.6 && s > best) { best = s; at = [u0 + l * C, u0 + i * C, y0 + (j - h + 1) * C, y0 + (j + 1) * C]; } } st.push(i); } }
    if (!at) break; out.push(at); hit([at[0] + 0.1, at[1] - 0.1, at[2] + 0.1, at[3] - 0.1]);
  }
  return out;
}
/** Fields of relief between flat bands, each as wide as a man can reach. */
export function fields(b: Builder, F: Front, d: Dress, a: number, c: number, y0: number, y1: number, wall: Look) {
  const p0 = a + 0.14, p1 = c - 0.14, q0 = y0 + 0.14, q1 = y1 - 0.14, m = Math.max(1, Math.round((p1 - p0) / 2.6)), n = Math.max(1, Math.round((q1 - q0) / 3.2)), G = 0.16, W = (p1 - p0 - (m - 1) * G) / m, H = (q1 - q0 - (n - 1) * G) / n; if (W < 0.7 || H < 0.9) return;
  for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const l = p0 + i * (W + G), s = q0 + j * (H + G); b.sweep(rail([[l, s], [l, s + H], [l + W, s + H], [l + W, s]], { closed: true }), d.suit === "classic" ? MOULDED : BOX(0.055, 0.05), d.suit === "classic" ? d.stone : { ...wall, layer: layer.paint, rough: 120, tint: wall.tint.map(v => v * 0.86) as [number, number, number] }, { at: planeOf(F.f) }); tiles(b, F, d.blind, l + 0.02, l + W - 0.02, s + 0.02, s + H - 0.02, 0, d.tint); }
}
/** What is done with bare wall: panels in a frame, a picture, a name painted on it; where only the neighbours look, the machines of the shops. */
export function fill(b: Builder, F: Front, d: Dress, o: { street: boolean; busy: number; id: number; machines: boolean; wall: Look; base: number }) {
  const { f } = F; if (F.to - F.from < 1.4 || F.high - F.low < 2.4) return; const seen = o.street || f.gap > 5 || !!f.curved, e = new Dice(o.id, Math.round(f.x * 2), Math.round(f.z * 2), 163); if (!seen && f.gap < 1.2) return;
  let pictures = 0, words = 0; const plane = (w: number) => ({ o: [f.x + f.nx * w, 0, f.z + f.nz * w] as V3, tx: f.tx, tz: f.tz, nx: f.nx, nz: f.nz });
  for (const [a, c, y0, y1] of bare(F, seen ? 7 : 6, F.low + 0.25)) {
    const w = c - a, h = y1 - y0, u = (a + c) / 2, y = (y0 + y1) / 2, what = seen ? e.weigh([[w > 1.8 && h > 2.4 && !pictures && !f.curved ? o.busy * 1.3 : 0, "picture"], [f.curved ? 0 : 2, "panels"], [!words && h > 4 && !f.curved ? o.busy * 1.1 : 0, "words"], [o.machines && !o.street ? 2.4 : 0, "machines"], [3, "seams"], [w < 2.6 && h > 5 && !o.street ? 1.2 : 0, "vents"]] as const) : e.weigh([[o.machines ? 4 : 0.6, "machines"], [w > 1.6 && h > 6 && f.gap > 3 && !words ? 0.8 : 0, "words"], [2, "seams"], [h > 5 ? 1.2 : 0, "vents"]] as const);
    if (what === "seams" && F.decor) {
      if (seen) dripEdges(b, f, F.levels, a, c, y0, y1, o.wall);
      continue;
    }
    if (what === "picture" || what === "words" || what === "panels") F.decor?.push([a + 0.05, c - 0.05, y0 + 0.05, y1 - 0.05]);
    if (what === "seams") {
      // The joints of its panels, covered with battens, every storey and every few metres.
      const m = Math.max(1, Math.round(w / e.pick([1.2, 1.8, 2.7]))), n = Math.max(1, Math.round(h / e.pick([0.9, 1.6, 3.2]))), M: Look = { ...o.wall, tint: o.wall.tint.map(v => v * e.pick([0.72, 0.8, 1.14])).map(v => Math.min(245, v)) as [number, number, number] }, O: V3 = [f.x, 0, f.z]; for (let i = 0; i <= m; i++) { const u = a + 0.1 + (w - 0.2) * i / m; b.slab(O, f.tx, f.tz, u - 0.024, u + 0.024, y0 + 0.05, y1 - 0.05, -0.01, 0.022, M, { bevel: 0.004, skip: "b" }); } for (let j = 0; j <= n; j++) { const v = y0 + 0.1 + (h - 0.2) * j / n; b.slab(O, f.tx, f.tz, a + 0.08, c - 0.08, v - 0.024, v + 0.024, -0.01, 0.03, M, { bevel: 0.004, skip: "b" }); }
    } else if (what === "vents") {
      // One room over the other has its fan here: a hood to each storey, and the pipe that goes up between them.
      const g = u - Math.min(0.5, w * 0.2); for (const l of F.levels) if (l > y0 - 0.2 && l + 2.4 < y1) { put(b, F, e.chance(0.7) ? "vent.hood" : "vent.big", g, l + 2.05, 0); if (e.chance(0.45)) put(b, F, "vent.range", g + 0.45, l + 1.95, 0); } const k = Math.max(1, Math.round(h / 3)); for (let j = 0; j < k; j++) put(b, F, "pipe.cables", u + Math.min(0.5, w * 0.25), y0 + j * h / k, 0, { sy: h / k / 3 });
    } else if (what === "picture") {
      pictures++; const W = Math.min(w - 0.4, h * 1.7, 4.4), H = Math.min(h - 0.7, w * 1.6, 5.2), v = Math.min(y, o.base + 13); if (v - H / 2 < y0 || H < 1.2) continue;
      poster(b, plane(0.02), { style: 0, color: 0, x: f.x + f.tx * u, y: v, z: f.z + f.tz * u, nx: f.nx, nz: f.nz, w: W, h: H, text: "" }, e, { along: u });
    } else if (what === "panels") {
      fields(b, F, d, a, c, y0, y1, o.wall);
    } else if (what === "words") {
      words++; const light = (o.wall.tint[0] + o.wall.tint[1] + o.wall.tint[2]) / 3 > 125, [ground] = colours(e), say = name(e), W = Math.min(w * 0.72, 1.9); write(b, plane(0.004), say, u, y, W, Math.min(h * 0.86, W * [...say].length * 1.15), { font: fontFor(say, e), look: look(light ? e.chance(0.5) ? ground === 0xf4f1ea || ground === 0xffffff ? 0x24272a : ground : 0x2c2f33 : 0xe9e4d8, layer.plaster, 0.9), vertical: true, raise: 0.004 });
    } else if (what === "machines") {
      // Units on their brackets one over the other, each with its pipe; or the duct of a kitchen that goes up to the roof.
      if (e.chance(0.7)) { const m = Math.min(4, Math.max(1, Math.floor((w - 0.1) / 1.25))), step = 1.45, n = Math.min(8, Math.floor((h - 0.3) / step)), l = u - (m - 1) * 0.625; for (let i = 0; i < m; i++) { let top = 0; for (let j = 0; j < n; j++) if (e.chance(0.82)) { put(b, F, "ac.wall", l + i * 1.25 - 0.08, y0 + 0.4 + j * step, 0); top = j + 1; } if (top) { const long = y0 + 0.4 + top * step - f.y0 - 0.3, k = Math.max(1, Math.round(long / 3)); for (let j = 0; j < k; j++) if (F.clear(l + i * 1.25 + 0.42, l + i * 1.25 + 0.56, f.y0 + 0.3 + j * long / k, f.y0 + 0.3 + (j + 1) * long / k)) put(b, F, "pipe.slim", l + i * 1.25 + 0.49, f.y0 + 0.3 + j * long / k, 0, { sy: long / k / 3, tint: 0xd8d4c8 }); } } }
      else { const n = Math.max(1, Math.round((h - 0.1) / 3)), s = h / n / 3; for (let j = 0; j < n; j++) put(b, F, "pipe.duct", u, y0 + j * 3 * s, 0, { sy: s });
        // It comes out of the wall in a bend, and ends in a hood over the roof or in one that looks down.
        cowl(b, f, u, y0, y1, y1 + (F.high - y1 < 1.2 ? F.high - y1 + 0.9 : 0));
        if (w > 2.2) for (let j = 0; j < n; j++) put(b, F, "pipe.cables", u + 0.7, y0 + j * 3 * s, 0, { sy: s }); }
    }
  }
}
