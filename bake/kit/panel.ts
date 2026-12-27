// Sheet metal with windows, doors and seams let into it. Everything lies on a curved sheet given by `at(u, v)`; each
// region is an outline at its own depth. The lines between them are exact edges of the mesh, so a simpler mesh keeps
// them, and a flat stretch costs next to nothing however large it is.
import earcut from "earcut";
import { rail, type Vec2, type Vec3 } from "@threert/sculpt";
import type { MeshData } from "@threert/three/virtual";
import type { Mat } from "../mats.ts";

export type Region = { outline: Vec2[]; /** Metres below the sheet. */ depth: number; mat: Mat | ((u: number, v: number) => Mat); inner?: Region[]; /** What the step down to it is made of. */ side?: Mat };
/** The sheet: a point of it, the way out, and the directions of u and v there. */
export type Sheet = (u: number, v: number) => { p: Vec3; n: Vec3; u: Vec3; v: Vec3 };

/** An outline with round corners, counter-clockwise. */
export const plate = (u: number, v: number, w: number, h: number, r = 0): Vec2[] => { const a = w / 2, b = h / 2, q = rail([[u - a, v - b], [u + a, v - b], [u + a, v + b], [u - a, v + b]], { closed: true, radius: r, tolerance: 0.0012, turn: 0.55 }), out: Vec2[] = []; for (const p of q.points) if (!out.length || Math.hypot(p.x - out[out.length - 1][0], p.y - out[out.length - 1][1]) > 1e-6) out.push([p.x, p.y]); if (Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 1e-6) out.pop(); return out; };

export class Sheets {
  readonly pos: number[] = []; readonly nor: number[] = []; readonly surf: number[] = []; readonly paint: number[] = []; readonly idx: number[] = [];
  private vertex(p: Vec3, n: Vec3, m: Mat, cavity = 0, edge = 0) { this.pos.push(...p); this.nor.push(...n); this.surf.push(...m.tint, m.layer); this.paint.push(m.rough, cavity, edge, m.extra); return this.pos.length / 3 - 1; }
  tri(a: number, b: number, c: number, flip = false) { if (flip) this.idx.push(a, c, b); else this.idx.push(a, b, c); }
  /** Lays regions on a sheet, cut along the lines `us` and `vs` where it bends or its stuff changes. */
  lay(at: Sheet, region: Region, us: readonly number[], vs: readonly number[], flip = false, from?: number) {
    const outline = cut(region.outline, us, vs), holes = (region.inner ?? []).map(r => cut(r.outline, us, vs)), flat: number[] = [], starts: number[] = [], pts: Vec2[] = [...outline];
    for (const h of holes) { starts.push(pts.length); pts.push(...h); } for (const p of pts) flat.push(p[0], p[1]);
    const t = earcut(flat, starts), out: Vec2[][] = [];
    for (let i = 0; i < t.length; i += 3) { let p = [pts[t[i]], pts[t[i + 1]], pts[t[i + 2]]]; if (area(p) < 0) p = [p[0], p[2], p[1]]; if (Math.abs(area(p)) > 1e-10) out.push(p); }
    let all = out; for (const [axis, lines] of [[0, us], [1, vs]] as const) for (const l of lines) all = all.flatMap(p => split(p, axis, l));
    const ids = new Map<string, number>();
    for (const p of all) {
      const cu = p.reduce((s, q) => s + q[0], 0) / p.length, cv = p.reduce((s, q) => s + q[1], 0) / p.length, m = typeof region.mat === "function" ? region.mat(cu, cv) : region.mat, key = `${m.tint},${m.layer},${m.rough},${m.extra}`;
      const v = p.map(([a, b]) => { const k = `${a.toFixed(6)},${b.toFixed(6)},${key}`; let i = ids.get(k); if (i === undefined) { const s = at(a, b); ids.set(k, i = this.vertex(add(s.p, s.n, -region.depth), s.n, m)); } return i; });
      for (let i = 2; i < v.length; i++) this.tri(v[0], v[i - 1], v[i], flip);
    }
    // The step down (or up) to it from what is round it.
    if (from !== undefined && Math.abs(from - region.depth) > 1e-6) {
      const m = region.side ?? (typeof region.mat === "function" ? region.mat(outline[0][0], outline[0][1]) : region.mat), n = outline.length, sunk = region.depth > from, dir = outline.map((p, i): Vec2 => { const q = outline[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[1] - p[1]) / l, -(q[0] - p[0]) / l]; });
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, w = (c: number, e: number): Vec2 => { const a = dir[e], b = dir[c], s = a[0] * b[0] + a[1] * b[1]; return s > 0.7 ? [a[0] + b[0], a[1] + b[1]] : dir[i]; }, na = w((i + n - 1) % n, i), nb = w(j, i), k = sunk ? -1 : 1;
        const v = ([[outline[i], na], [outline[j], nb]] as const).flatMap(([p, d]) => { const s = at(p[0], p[1]), l = Math.hypot(d[0], d[1]) || 1, q: Vec3 = [0, 1, 2].map(c => (s.u[c] * d[0] + s.v[c] * d[1]) / l * k) as unknown as Vec3; return [this.vertex(add(s.p, s.n, -from), q, m, 0), this.vertex(add(s.p, s.n, -region.depth), q, m, sunk ? 120 : 0)]; });
        this.tri(v[0], v[2], v[3], flip === sunk); this.tri(v[0], v[3], v[1], flip === sunk);
      }
    }
    for (const r of region.inner ?? []) this.lay(at, r, us, vs, flip, region.depth);
  }
  /** Rows of points joined to a skin: each point with its normal. */
  skin(rows: { p: Vec3; n: Vec3 }[][], mat: (row: number, k: number) => Mat, flip = false) {
    for (let r = 0; r + 1 < rows.length; r++) for (let k = 0; k + 1 < rows[r].length; k++) { const m = mat(r, k), v = [rows[r][k], rows[r][k + 1], rows[r + 1][k + 1], rows[r + 1][k]].map(q => this.vertex(q.p, q.n, m)); this.tri(v[0], v[1], v[2], flip); this.tri(v[0], v[2], v[3], flip); }
  }
  mesh(): MeshData { return { position: Float32Array.from(this.pos), normal: Float32Array.from(this.nor), surf: Uint8Array.from(this.surf), paint: Uint8Array.from(this.paint), index: Uint32Array.from(this.idx) }; }
}
const add = (p: Vec3, n: Vec3, d: number): Vec3 => [p[0] + n[0] * d, p[1] + n[1] * d, p[2] + n[2] * d];
const area = (p: Vec2[]) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a[0] * b[1] - a[1] * b[0]; } return s / 2; };
/** An outline with a point wherever it crosses a line. */
function cut(o: Vec2[], us: readonly number[], vs: readonly number[]): Vec2[] {
  const out: Vec2[] = [];
  o.forEach((a, i) => { const b = o[(i + 1) % o.length], at: number[] = [0]; for (const [c, lines] of [[0, us], [1, vs]] as const) for (const l of lines) { const t = (l - a[c]) / (b[c] - a[c]); if (t > 1e-6 && t < 1 - 1e-6) at.push(t); } for (const t of at.sort((x, y) => x - y)) out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); });
  return out;
}
/** A convex polygon on both sides of a line. */
function split(p: Vec2[], c: 0 | 1, l: number): Vec2[][] {
  const lo: Vec2[] = [], hi: Vec2[] = [];
  p.forEach((a, i) => { const b = p[(i + 1) % p.length], da = a[c] - l, db = b[c] - l; if (da <= 1e-7) lo.push(a); if (da >= -1e-7) hi.push(a); if ((da < -1e-7 && db > 1e-7) || (da > 1e-7 && db < -1e-7)) { const t = da / (da - db), q: Vec2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; lo.push(q); hi.push(q); } });
  return [lo, hi].filter(q => q.length > 2 && Math.abs(area(q)) > 1e-10);
}
