// Road signs as Japan has them: plates of sheet metal with their figures cut from film, their backs, the bands that hold them to the
// post. The front looks along z, the middle of a plate lies on the axis of its post.
import clipping from "polygon-clipping";
import earcut from "earcut";
import { rail } from "@threert/sculpt";
import type { MeshData } from "@threert/three/virtual";
import { outlines } from "../city/text.ts";
import { SIGN, TINTED, layer } from "../layers.ts";
import type { Piece } from "./index.ts";

type Pt = [number, number]; type Shape = Pt[][];
const RED = 0xb8121b, BLUE = 0x17479e, WHITE = 0xe9eae6, INK = 0x17191c, YELLOW = 0xf0b400, BACK = 0x9fa4a6, STEEL = 0xa9aeb1;
export class Plate {
  readonly pos: number[] = []; readonly nor: number[] = []; readonly surf: number[] = []; readonly paint: number[] = []; readonly idx: number[] = []; readonly uv: number[] = [];
  vertex(p: number[], n: number[], hex: number, metal = false) { this.pos.push(...p); this.nor.push(...n); this.surf.push(hex >> 16 & 255, hex >> 8 & 255, hex & 255, metal ? layer.metal : layer.paint); this.paint.push(metal ? 120 : 95, 0, 0, metal ? 170 : 0); this.uv.push(0, 0); return this.pos.length / 3 - 1; }
  /** Film in one colour, `z` in front of the post's axis. */
  film(shapes: Shape[], z: number, hex: number, back = false) { for (const s of shapes) { const flat = s.flat(2) as number[], holes: number[] = []; let c = 0; for (const r of s.slice(0, -1)) holes.push(c += r.length); const t = earcut(flat, holes), i = s.flat().map(([x, y]) => this.vertex([x, y, z], [0, 0, back ? -1 : 1], hex)); for (let k = 0; k < t.length; k += 3) { const [a, b, d] = [t[k], t[k + 1], t[k + 2]].map(j => s.flat()[j]), up = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) > 0; this.idx.push(i[t[k]], i[t[k + (up !== back ? 1 : 2)]], i[t[k + (up !== back ? 2 : 1)]]); } } }
  /** A picture of signs.ts: which sheet, and what part of it. `tinted`: on the vehicle's own paint. */
  picture(x0: number, x1: number, y0: number, y1: number, z: number, sheet: number, [u0, v0, u1, v1]: readonly number[], tinted = false) {
    const c = ([[x0, y0, u0, v0], [x1, y0, u1, v0], [x1, y1, u1, v1], [x0, y1, u0, v1]] as const).map(([x, y, u, v]) => { const i = this.vertex([x, y, z], [0, 0, 1], 0xffffff); this.surf[i * 4 + 3] = SIGN + (tinted ? TINTED : 0); this.paint.splice(i * 4, 4, 95, sheet, 0, 0); this.uv.splice(i * 2, 2, u, v); return i; }); this.idx.push(c[0], c[1], c[2], c[0], c[2], c[3]);
  }
  /** What goes round an outline. */
  rim(r: Pt[], z0: number, z1: number, hex: number) { const n = r.length, ccw = area(r) > 0 ? 1 : -1; for (let i = 0; i < n; i++) { const a = r[i], b = r[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, N = [(b[1] - a[1]) / l * ccw, -(b[0] - a[0]) / l * ccw, 0], v = [[...a, z0], [...b, z0], [...b, z1], [...a, z1]].map(p => this.vertex(p, N, hex)); if (ccw > 0) this.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); else this.idx.push(v[0], v[2], v[1], v[0], v[3], v[2]); } }
  block(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, hex: number) { const c = (x: number, y: number, z: number) => [x, y, z], f = (a: number[], b: number[], d: number[], e: number[], n: number[]) => { const v = [a, b, d, e].map(p => this.vertex(p, n, hex, true)); this.idx.push(v[0], v[1], v[2], v[0], v[2], v[3]); }; f(c(x0, y0, z0), c(x0, y1, z0), c(x1, y1, z0), c(x1, y0, z0), [0, 0, -1]); f(c(x0, y1, z0), c(x0, y1, z1), c(x1, y1, z1), c(x1, y1, z0), [0, 1, 0]); f(c(x0, y0, z1), c(x0, y0, z0), c(x1, y0, z0), c(x1, y0, z1), [0, -1, 0]); f(c(x0, y0, z1), c(x0, y1, z1), c(x0, y1, z0), c(x0, y0, z0), [-1, 0, 0]); f(c(x1, y0, z0), c(x1, y1, z0), c(x1, y1, z1), c(x1, y0, z1), [1, 0, 0]); }
  mesh(): MeshData { return { position: Float32Array.from(this.pos), normal: Float32Array.from(this.nor), surf: Uint8Array.from(this.surf), paint: Uint8Array.from(this.paint), index: Uint32Array.from(this.idx), ...(this.uv.some(v => v) && { uv: Float32Array.from(this.uv) }) }; }
}
const area = (r: Pt[]) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const disc = (r: number, x = 0, y = 0, n = 40): Pt[] => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * 6.28318) * r, y + Math.sin(i / n * 6.28318) * r]);
const box = (w: number, h: number, x = 0, y = 0, r = 0): Pt[] => { if (!r) return [[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]]; const o: Pt[] = []; for (const [sx, sy, a0] of [[1, -1, -Math.PI / 2], [1, 1, 0], [-1, 1, Math.PI / 2], [-1, -1, Math.PI]]) for (let k = 0; k <= 4; k++) { const a = a0 + k * Math.PI / 8; o.push([x + sx * (w / 2 - r) + Math.cos(a) * r, y + sy * (h / 2 - r) + Math.sin(a) * r]); } return o; };
const turned = (r: Pt[], a: number): Pt[] => r.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]);
const both = (a: Shape[], b: Shape): Shape[] => (clipping.intersection(a as any, [b] as any) as any as Shape[]).map(p => p.map(r => r.slice(0, -1) as Pt[]));
const joined = (...a: Shape[]): Shape[] => (clipping.union(a[0] as any, ...a.slice(1).map(s => [s]) as any) as any as Shape[]).map(p => p.map(r => r.slice(0, -1) as Pt[]));
/** A line of some width, with its corners filled. */
const stroke = (pts: Pt[], w: number): Shape[] => { const l = rail(pts, { tolerance: 0.004 }); void l; return joined(...pts.slice(1).map((b, i): Shape => { const a = pts[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d * w / 2, ny = (b[0] - a[0]) / d * w / 2; return [[[a[0] + nx, a[1] + ny], [a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny]]]; }), ...pts.slice(1, -1).map((p): Shape => [disc(w / 2, p[0], p[1], 12)])); };
/** Writing in the middle of (x, y), `h` high, no wider than `w`. */
export const words = (text: string, x: number, y: number, h: number, w: number, font = 1): Shape[] => { const g = [...text].map(c => outlines(font, c)), long = g.reduce((s, q) => s + (q?.advance ?? 0.4), 0), k = Math.min(1, w / (long * h)); let at = x - long * h * k / 2; const out: Shape[] = []; for (const q of g) { for (const s of q?.shapes ?? []) out.push(s.map(r => r.map(([a, b]): Pt => [at + a * h * k, y + (b - 0.37) * h]))); at += (q?.advance ?? 0.4) * h * k; } return out; };
const arrow = (x0: number, y0: number, x1: number, y1: number, w: number, head: number): Shape => { const l = Math.hypot(x1 - x0, y1 - y0), a = Math.atan2(y1 - y0, x1 - x0), p: Pt[] = [[0, -w / 2], [l - head, -w / 2], [l - head, -head * 0.62], [l, 0], [l - head, head * 0.62], [l - head, w / 2], [0, w / 2]]; return [turned(p, a).map(([x, y]): Pt => [x + x0, y + y0])]; };

const Z = 0.046, STEP = 0.0022;
/** A plate of an outline, its films from below upwards, its back and the bands round the post. */
function plate(outline: Pt[], films: [Shape[], number][], bands: number[] = [0]): () => MeshData {
  return () => { const p = new Plate(); let z = Z; for (const [s, c] of films) { p.film(s, z, c); z += STEP; } p.film([[outline]], Z - 0.004, BACK, true); p.rim(outline, Z - 0.004, Z, BACK); const wide = Math.max(...outline.map(q => q[0])); for (const y of bands) { p.block(-wide * 0.72, wide * 0.72, y - 0.018, y + 0.018, Z - 0.02, Z - 0.0042, STEEL); p.block(-0.045, 0.045, y - 0.015, y + 0.015, -0.036, Z - 0.02, STEEL); } return p.mesh(); };
}
const R = 0.3, whole: Pt[] = disc(R), slash = (a: number, w = 0.055) => both([[turned(box(2, w), a)]], [disc(R - 0.02)]);
const pentagon: Pt[] = [[-0.33, -0.3], [0.33, -0.3], [0.33, 0.08], [0, 0.36], [-0.33, 0.08]];
const person = (x: number, y: number, k: number): Shape[] => [[disc(0.045 * k, x, y + 0.2 * k, 16)], ...joined([[[x - 0.05 * k, y + 0.13 * k], [x + 0.05 * k, y + 0.13 * k], [x + 0.035 * k, y - 0.03 * k], [x - 0.035 * k, y - 0.03 * k]]], ...stroke([[x - 0.02 * k, y], [x - 0.1 * k, y - 0.2 * k]], 0.045 * k), ...stroke([[x + 0.01 * k, y], [x + 0.07 * k, y - 0.09 * k], [x + 0.11 * k, y - 0.2 * k]], 0.045 * k), ...stroke([[x - 0.03 * k, y + 0.11 * k], [x - 0.12 * k, y + 0.01 * k]], 0.03 * k), ...stroke([[x + 0.03 * k, y + 0.11 * k], [x + 0.11 * k, y + 0.03 * k]], 0.03 * k))];
const limit = (n: string) => plate(whole, [[[[whole]], RED], [[[disc(0.225)]], WHITE], [words(n, 0, 0, 0.27, 0.34, 3), BLUE]]);
const small = (w: number, h: number, films: [Shape[], number][]) => plate(box(w, h, 0, 0, 0.012), [[[[box(w, h, 0, 0, 0.012)]], WHITE], ...films]);

export const roadsigns: Record<string, Piece> = Object.fromEntries(Object.entries({
  "sign.nostop": plate(whole, [[[[whole]], RED], [[[disc(0.245)]], BLUE], [joined(...slash(-Math.PI / 4), ...slash(Math.PI / 4)), RED]]),
  "sign.nopark": plate(whole, [[[[whole]], RED], [[[disc(0.245)]], BLUE], [slash(-Math.PI / 4), RED]]),
  "sign.noturn": plate(whole, [[[[whole]], RED], [[[disc(0.24)]], WHITE], [joined(...stroke([[-0.085, -0.13], [-0.085, 0.05], ...[1, 2, 3, 4, 5].map((k): Pt => [-0.085 * Math.cos(k * Math.PI / 6), 0.05 + 0.085 * Math.sin(k * Math.PI / 6)]), [0.085, 0.05], [0.085, -0.02]], 0.05), [[[0.01, -0.02], [0.16, -0.02], [0.085, -0.13]]]), INK], [slash(-Math.PI / 4, 0.04), RED]]),
  "sign.noentry": plate(whole, [[[[whole]], WHITE], [[[disc(0.288)]], RED], [[[box(0.42, 0.1)]], WHITE]]),
  "sign.ahead": plate(whole, [[[[whole]], WHITE], [[[disc(0.286)]], BLUE], [[arrow(0, -0.2, 0, 0.21, 0.075, 0.15)], WHITE]]),
  "sign.left": plate(whole, [[[[whole]], WHITE], [[[disc(0.286)]], BLUE], [joined(arrow(0, -0.2, 0, 0.21, 0.07, 0.13), arrow(0.02, -0.03, -0.2, -0.03, 0.06, 0.11)), WHITE]]),
  "sign.cycles": plate(whole, [[[[whole]], WHITE], [[[disc(0.286)]], BLUE], [[...person(0.09, 0.02, 0.85), ...person(-0.05, 0.06, 0.6), [disc(0.052, -0.14, -0.13, 20), disc(0.034, -0.14, -0.13, 20)], [disc(0.052, 0.0, -0.13, 20), disc(0.034, 0.0, -0.13, 20)], ...stroke([[-0.14, -0.13], [-0.09, -0.04], [-0.02, -0.04], [0, -0.13]], 0.018)], WHITE]]),
  "sign.limit30": limit("30"), "sign.limit40": limit("40"), "sign.limit50": limit("50"),
  "sign.crossing": plate(pentagon, [[[[pentagon]], WHITE], [[[pentagon.map(([x, y]): Pt => [x * 0.95, y * 0.95 - 0.001])]], BLUE], [[[[[0, 0.27], [0.25, -0.24], [-0.25, -0.24]]]], WHITE], [[...person(0, -0.02, 0.92), ...[-0.15, -0.05, 0.05, 0.15].map((x): Shape => [[[x - 0.03, -0.235], [x + 0.03, -0.235], [x + 0.025, -0.21], [x - 0.025, -0.21]]])], INK]]),
  "sign.oneway": plate(box(0.9, 0.32, 0, 0, 0.02), [[[[box(0.9, 0.32, 0, 0, 0.02)]], WHITE], [[[box(0.876, 0.296, 0, 0, 0.015)]], BLUE], [[arrow(-0.36, 0, 0.37, 0, 0.1, 0.2)], WHITE]]),
  "sign.hours": small(0.44, 0.2, [[words("8-20", 0, 0.035, 0.12, 0.36, 3), INK], [joined(arrow(0.02, -0.06, -0.19, -0.06, 0.018, 0.05), arrow(-0.02, -0.06, 0.19, -0.06, 0.018, 0.05)), RED]]),
  "sign.along": small(0.44, 0.13, [[joined(arrow(0.02, 0, -0.19, 0, 0.022, 0.06), arrow(-0.02, 0, 0.19, 0, 0.022, 0.06)), RED]]),
  "sign.cycleson": small(0.44, 0.2, [[words("自転車を除く", 0, 0, 0.1, 0.4, 3), INK]]),
  "sign.school": plate(turned(box(0.46, 0.46, 0, 0, 0.03), Math.PI / 4), [[[[turned(box(0.46, 0.46, 0, 0, 0.03), Math.PI / 4)]], YELLOW], [[[turned(box(0.43, 0.43, 0, 0, 0.02), Math.PI / 4), turned(box(0.41, 0.41, 0, 0, 0.02), Math.PI / 4)]], INK], [[...person(-0.09, 0, 0.8), ...person(0.1, -0.02, 0.68)], INK]]),
}).map(([n, mesh]) => [n, { mesh }]));
