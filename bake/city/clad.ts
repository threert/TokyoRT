// What a wall is made of. A real one is never a single skin with holes in it: it is laid out from its openings, in pieces that
// can be carried, cast or left to stretch, and every piece ends at a joint that lines up with a window or a floor. Here a
// facet is divided the same way: along the edges of its own openings and storeys, then into parts no larger than its stuff
// allows. Each piece is a plate of its own, a little proud, with an open joint round it, and a shade off its neighbours.
import { layer } from "../layers.ts";
import { BARE } from "./edges.ts";
import { look, type Builder, type Look, type V3 } from "./build.ts";
import type { Dice } from "./data.ts";
import type { Facet } from "./mass.ts";

export type Rect = [number, number, number, number];
export type Cladding = {
  /** Which lines run through: all, those of the piers, or those of the floors. */
  how: "grid" | "piers" | "bands";
  /** Metres that plates stand out, those of piers, the joint between them, the largest one, its worn edge, how much one differs from the next. */
  out: number; proud: number; gap: number; wide: number; high: number; bevel: number; tone: number;
  /** What the parts between the lines are of; holes of the ties, where concrete was cast between boards. */
  second: Look; ties: boolean;
};
const toned = (m: Look, k: number): Look => ({ ...m, tint: m.tint.map(v => Math.max(4, Math.min(246, v * k))) as [number, number, number] });
const TILED = new Set<number>([layer.tile45x95, layer.tile45, layer.tileNicho, layer.tileBorder, layer.brick]);
export function cladding(kind: string, wall: Look, accent: Look, storey: number, d: Dice): Cladding {
  const tiled = TILED.has(wall.layer), cast = wall.layer === layer.concrete, sheet = wall.layer === layer.paint || wall.layer === layer.metal || wall.layer === layer.granite, how = d.weigh([[2, "grid"], [2.2, "piers"], [2, "bands"]] as const), dim = wall.tint[0] * 0.3 + wall.tint[1] * 0.6 + wall.tint[2] * 0.1 < 120;
  return {
    how, out: tiled ? d.range(0.012, 0.02) : cast ? 0.012 : sheet ? d.range(0.02, 0.032) : d.range(0.012, 0.022), proud: how === "piers" ? d.pick([0.03, 0.045, 0.06]) : 0.03, gap: tiled ? 0.016 : cast ? 0.01 : sheet ? d.pick([0.012, 0.016, 0.02]) : 0.02,
    wide: tiled ? d.range(2.4, 3.6) : cast ? 1.8 : sheet ? d.pick([0.9, 1.2, 1.5, 1.8, 2.4]) : d.range(1.8, 3.2), high: tiled ? storey : cast ? 0.9 : sheet ? d.pick([0.6, 0.9, 1.2, storey]) : d.pick([1.2, storey / 2, storey]), bevel: sheet ? 0.004 : 0.003, tone: sheet || cast ? 0.035 : 0.02,
    second: kind !== "flats" && d.chance(0.55) ? { ...accent, extra: 0 } : d.chance(0.75) ? toned({ ...wall, extra: 0 }, dim ? d.range(1.2, 1.55) : d.range(0.62, 0.86)) : { ...wall, extra: 0 }, ties: cast,
  };
}
/** Lines at `list` between `a` and `c`, those too near to one another left out, and more where they are farther apart than `most`. */
function lines(a: number, c: number, list: number[], most: number, near: number): number[] {
  const out = [a]; for (const v of [...list].sort((p, q) => p - q)) if (v > out[out.length - 1] + near && v < c - near) out.push(v); out.push(c);
  return out.flatMap((v, i) => { if (!i) return [v]; const p = out[i - 1], n = Math.max(1, Math.ceil((v - p) / most - 0.12)); return Array.from({ length: n }, (_, k) => p + (v - p) * (k + 1) / n); });
}
export type Zone = {
  u0: number; u1: number; y0: number; y1: number; levels: number[]; /** Openings, and what else is on the wall that a plate would run into. */ holes: Rect[]; /** What stands close before it, so that nothing may be proud there. */ near: Rect[];
  /** Metres out from the wall, and whether a piece fits there. */ w: number; fits?: (u0: number, u1: number, y0: number, y1: number) => boolean;
  /** Seen only from afar or by neighbours: plates of a whole storey. */ plain: boolean; base: number;
};
export function clad(b: Builder, f: Facet, c: Cladding, wall: Look, z: Zone) {
  if (BARE || z.u1 - z.u0 < 0.3 || z.y1 - z.y0 < 0.3) return;
  const O: V3 = [f.x, 0, f.z], G = c.gap / 2, stuff: Look = { ...wall, extra: 0 }, floors = [z.y0, ...z.levels.filter(y => y > z.y0 + 0.5 && y < z.y1 - 0.5), z.y1];
  for (let k = 0; k + 1 < floors.length; k++) {
    const y0 = floors[k], y1 = floors[k + 1], here = z.holes.filter(h => h[2] < y1 - 0.02 && h[3] > y0 + 0.02 && h[0] < z.u1 && h[1] > z.u0), far = z.plain || y0 > z.base + 38, wide = far ? Math.max(c.wide, 2.6) : c.wide, high = far ? 9 : c.high;
    // Heights that several openings share are lines of the wall; what one part alone has is cut round it.
    const V = lines(y0, y1, here.flatMap(h => [h[2], h[3]]).filter(v => v > y0 + 0.2 && v < y1 - 0.2), high, 0.24), U = lines(z.u0, z.u1, here.flatMap(h => [h[0], h[1]]), wide, 0.13), n = U.length - 1, m = V.length - 1;
    const taken = new Uint8Array(n * m); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) if (here.some(h => Math.min(h[1], U[i + 1]) - Math.max(h[0], U[i]) > 0.02 && Math.min(h[3], V[j + 1]) - Math.max(h[2], V[j]) > 0.02)) taken[j * n + i] = 1;
    const plate = (i0: number, i1: number, j0: number, j1: number, first: boolean) => {
      const u0 = U[i0] + G, u1 = U[i1] - G, v0 = V[j0] + G, v1 = V[j1] - G; if (u1 - u0 < 0.07 || v1 - v0 < 0.07 || (z.fits && !z.fits(u0, u1, v0, v1))) return;
      const tight = z.near.some(h => h[0] < u1 && h[1] > u0 && h[2] < v1 && h[3] > v0), out = first && c.how === "piers" && !tight ? c.proud : c.out, q = ((i0 * 7 + j0 * 13 + k * 5) * 2654435761 >>> 0) / 4294967296, under = here.some(h => h[2] > v1 - 0.1 && h[2] < v1 + 0.3 && h[0] < u1 && h[1] > u0), m0 = first ? stuff : c.second, M = { ...toned(m0, 1 + (q - 0.5) * 2 * c.tone), extra: under ? 90 : v0 < z.base + 0.9 ? 40 : 12 };
      b.slab(O, f.tx, f.tz, u0, u1, v0, v1, z.w - 0.01, z.w + out, M, { /* A worn edge is only seen from near. */ bevel: far || v0 > z.base + 8 ? 0 : c.bevel, skip: "b" });
      if (c.ties && !far && first && v0 < z.base + 16) for (const s of [0.22, 0.78]) for (const t of [0.25, 0.75]) if ((u1 - u0) > 0.7 && v1 - v0 > 0.4) { const u = u0 + (u1 - u0) * s, v = v0 + (v1 - v0) * t; b.slab(O, f.tx, f.tz, u - 0.017, u + 0.017, v - 0.017, v + 0.017, z.w + out - 0.004, z.w + out + 0.0008, TIE, { bevel: 0, skip: "blrtd" }); }
    };
    if (c.how === "bands") {
      // Rows without a window run through; what is between windows is of the second stuff.
      for (let j = 0; j < m; j++) { let through = true; for (let i = 0; i < n; i++) if (taken[j * n + i]) through = false; for (let i = 0; i < n; i++) if (!taken[j * n + i]) plate(i, i + 1, j, j + 1, through); }
    } else for (let i = 0; i < n; i++) {
      let free = true; for (let j = 0; j < m; j++) if (taken[j * n + i]) free = false;
      for (let j = 0; j < m; j++) { if (taken[j * n + i]) continue; if (c.how === "piers" && free) { let e = j; while (e + 1 < m && V[e + 2] - V[j] < Math.max(high, 1.9)) e++; plate(i, i + 1, j, e + 1, true); j = e; } else plate(i, i + 1, j, j + 1, c.how === "grid" || free); }
    }
  }
}
const TIE = look(0x3b3a37, layer.concrete, 0.95), JOINT = look(0x262523, layer.paint, 0.95);
/** Joints round a pier or a beam that stands out `d`, one every `every` metres of its height. */
export function rings(b: Builder, f: Facet, u: number, w: number, d: number, y0: number, y1: number, every: number) {
  if (BARE) return; const n = Math.max(1, Math.round((y1 - y0) / every)); for (let i = 0; i < n; i++) { const y = y0 + (y1 - y0) * (i + 0.5) / n; b.slab([f.x, 0, f.z], f.tx, f.tz, u - w / 2 - 0.0012, u + w / 2 + 0.0012, y - 0.006, y + 0.006, -0.01, d + 0.0012, JOINT, { bevel: 0, skip: "b" }); }
}
/** The upright joints of a beam or a belt whose face is `d` out: where one piece of it ends. */
export function seams(b: Builder, f: Facet, us: number[], d: number, y0: number, y1: number) { if (BARE) return; for (const u of us) b.slab([f.x, 0, f.z], f.tx, f.tz, u - 0.006, u + 0.006, y0, y1, d - 0.02, d + 0.0012, JOINT, { bevel: 0, skip: "b" }); }
