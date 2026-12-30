// Collects the triangles of a tile, in metres from the tile's corner, and the parts of the kit that stand in it.
import earcut from "earcut";
import type { PlacementTrace } from "./placement.ts";
import { beside, rail, sweep, type Rail, type SweepOptions } from "@threert/sculpt";
import type { MeshData } from "@threert/three/virtual";
import { GLASS } from "../layers.ts";
import type { Mat } from "../mats.ts";
/** Of these there are several, filled differently: which one stands somewhere goes by the place, so that two side by side are seldom alike. */
const KIN: Record<string, number> = { "in.wall": 4, "in.wall2": 4, "in.liquor": 4, "in.books": 2, "in.covers": 3, "in.gondola": 3, "in.gondola2": 3 };

export type V3 = [number, number, number];
export type Placed = { piece: string; /** Position, turn about y, scale. */ x: number; y: number; z: number; turn: number; sx: number; sy: number; sz: number; tint: number; seed: number; /** How much the ground rises under it, per metre along x and z. */ slope?: [number, number] };
export type Look = Mat & { cavity?: number; edge?: number; /** What it is taken for from afar, if it is too thin to be seen there. */ far?: Mat };

export const look = (hex: number, layer: number, rough = 0.9, extra = 0): Look => ({ tint: [hex >> 16 & 255, hex >> 8 & 255, hex & 255], layer, rough: Math.round(rough * 255), extra: Math.round(extra * 255) });

export class Builder {
  readonly pos: number[] = []; readonly nor: number[] = []; readonly surf: number[] = []; readonly paint: number[] = []; readonly uv: number[] = []; readonly idx: number[] = [];
  readonly placed: Placed[] = [];
  /** Custom canopies are mesh, not kit pieces. The ground pass needs
   * their drip edges in the same local frame as the placed awnings. */
  readonly canopies: { x:number; y:number; z:number; turn:number; half:number; reach:number }[] = [];
  /** Non-overlapping index ranges whose depth matters to local lights.
   * Recorded after placement, in increasing order. */
  readonly smallShadows: [number,number][] = [];
  readonly cases: import("../../src/street-format.ts").DisplayCase[] = [];
  /** Enabled for a local replay only. */
  declare trace?: PlacementTrace;
  /** Named sheets are appended after the survey-dependent fascia layers. */
  declare programs?: Readonly<Record<string, number>>;
  /** Garden walls, fences and hedges, in the city's metres: nothing else stands in them. */
  readonly fences: [number, number, number, number][] = [];
  /** Points where a pipe goes into something or is closed: whoever looks for loose ends leaves them out. */
  readonly finished: V3[] = [];
  /** Feet of corners on streets, and whether something was put there. */
  readonly corners: { at: V3; done: boolean }[] = [];
  /** Signs that stand out from walls: where each is, how far it reaches, from where to where. */
  readonly blades: { x: number; z: number; w: number; y0: number; y1: number }[] = [];
  /** Triangles by who made them, for measuring. */ readonly tally = new Map<string, number>(); private last = 0;
  count(who: string) { const n = this.idx.length / 3; this.tally.set(who, (this.tally.get(who) ?? 0) + n - this.last); this.last = n; }
  /** Opt-in through the installation recipe. The renderer can display
   * both original cells and cells with fixed lighting coefficients. */
  walkLighting=false;
  readonly ox: number; readonly oz: number;
  constructor(ox: number, oz: number) { this.ox = ox; this.oz = oz; }

  vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, m: Look, cavity = m.cavity ?? 0, edge = m.edge ?? 0, u = 0, v = 0): number {
    const i = this.pos.length / 3;
    this.pos.push(x - this.ox, y, z - this.oz); this.nor.push(nx, ny, nz); this.uv.push(u, v);
    this.surf.push(m.tint[0], m.tint[1], m.tint[2], m.layer); this.paint.push(m.rough, cavity, edge, m.extra); if (m.far) this.afar.push([i, m.far]);
    return i;
  }
  /** Another mesh about the same origin. */
  add(m: MeshData) { const at = this.pos.length / 3; for (const [to, from] of [[this.pos, m.position], [this.nor, m.normal], [this.surf, m.surf!], [this.paint, m.paint!], [this.uv, m.uv!]] as const) for (const v of from) to.push(v); for (const i of m.index) this.idx.push(at + i); }
  /** Light that only rays meet: what the lamps of a room give together. */
  get glows(): Builder { return this.lit ??= new Builder(this.ox, this.oz); } lit?: Builder;
  /** Runs of the index that lie in rooms: nobody sees them from afar. */
  readonly rooms: [number, number][] = []; private readonly afar: [number, Mat][] = [];
  inside(f: () => void) { const from = this.idx.length; f(); this.rooms.push([from, this.idx.length]); }
  tri(a: number, b: number, c: number) { this.idx.push(a, b, c); }
  /** Corners counter-clockwise seen from the front. */
  quad(a: V3, b: V3, c: V3, d: V3, m: Look, cavity?: number, uv?: [number, number, number, number]) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = Math.hypot(nx, ny, nz);
    if (l < 1e-7) return;
    const n: V3 = [nx / l, ny / l, nz / l], w = uv ?? [0, 0, 0, 0];
    const i = this.vertex(...a, ...n, m, cavity, undefined, w[0], w[1]), j = this.vertex(...b, ...n, m, cavity, undefined, w[2], w[1]), k = this.vertex(...c, ...n, m, cavity, undefined, w[2], w[3]), o = this.vertex(...d, ...n, m, cavity, undefined, w[0], w[3]);
    this.idx.push(i, j, k, i, k, o);
  }
  /** A box with one axis along (tx, tz): `u` along, `v` up, `w` out; from one corner to the other. Bevelled if `bevel`. */
  slab(o: V3, tx: number, tz: number, u0: number, u1: number, v0: number, v1: number, w0: number, w1: number, m: Look, { bevel = Math.min(0.012, Math.min(Math.abs(u1 - u0), Math.abs(v1 - v0), Math.abs(w1 - w0)) * 0.16), skip = "" }: { bevel?: number; skip?: string } = {}) {
    const b = bevel < 0.0012 ? 0 : bevel, nx = -tz, nz = tx, e: Look = { ...m, edge: 160 }, lo: V3 = [u0, v0, w0], hi: V3 = [u1, v1, w1], at = (q: V3): V3 => [o[0] + tx * q[0] + nx * q[2], o[1] + q[1], o[2] + tz * q[0] + nz * q[2]];
    // Faces: f(ront) w1, b(ack) w0, l u0, r u1, t(op) v1, d(own) v0. By axis and side: is it there, where does it lie.
    const NAMES = ["lr", "dt", "bf"], has = (axis: number, side: number) => !skip.includes(NAMES[axis][side]), end = (axis: number, side: number) => side ? hi[axis] : lo[axis];
    // Where two faces meet the edge is taken off. What is narrower than a finger is left sharp behind and below: nobody sees that it is, but a gap one sees.
    const cut = (a: number, i: number, c: number, j: number) => b > 0 && has(a, i) && has(c, j) && (b >= 0.008 || (a === 1 && i === 1) || (c === 1 && j === 1) || (a === 2 && i === 1) || (c === 2 && j === 1)) ? b : 0;
    // Corners come in a ring; it is turned so that it looks out.
    const ring = (q: V3[], out: V3, k: Look) => { const n = [1, 2, 0].map((x, i) => { const y = [2, 0, 1][i]; return (q[1][x] - q[0][x]) * (q[2][y] - q[0][y]) - (q[1][y] - q[0][y]) * (q[2][x] - q[0][x]); }), front = n[0] * out[0] + n[1] * out[1] + n[2] * out[2] > 0; return front ? q : [q[0], ...q.slice(1).reverse()]; };
    for (let a = 0; a < 3; a++) for (const i of [0, 1]) if (has(a, i)) {
      const c = (a + 1) % 3, d = (a + 2) % 3, out: V3 = [0, 0, 0]; out[a] = i ? 1 : -1;
      const c0 = lo[c] + cut(a, i, c, 0), c1 = hi[c] - cut(a, i, c, 1), d0 = lo[d] + cut(a, i, d, 0), d1 = hi[d] - cut(a, i, d, 1), put = (x: number, y: number): V3 => { const q: V3 = [0, 0, 0]; q[a] = end(a, i); q[c] = x; q[d] = y; return q; };
      const [q0, q1, q2, q3] = ring([put(c0, d0), put(c1, d0), put(c1, d1), put(c0, d1)], out, m).map(at); this.quad(q0, q1, q2, q3, m);
      // Its edges with the faces of the next axis.
      for (const j of [0, 1]) if (cut(a, i, c, j)) {
        const way: V3 = [0, 0, 0]; way[a] = i ? 1 : -1; way[c] = j ? 1 : -1; const e0 = lo[d] + (cut(a, i, d, 0) && cut(c, j, d, 0) ? b : 0), e1 = hi[d] - (cut(a, i, d, 1) && cut(c, j, d, 1) ? b : 0);
        const on = (first: boolean, y: number): V3 => { const q: V3 = [0, 0, 0]; q[a] = end(a, i) - (first ? 0 : b * way[a]); q[c] = end(c, j) - (first ? b * way[c] : 0); q[d] = y; return q; }, [r0, r1, r2, r3] = ring([on(true, e0), on(false, e0), on(false, e1), on(true, e1)], way, e).map(at); this.quad(r0, r1, r2, r3, e);
      }
    }
    // And the corners between three of them.
    if (b) for (const i of [0, 1]) for (const j of [0, 1]) for (const k of [0, 1]) if (cut(0, i, 1, j) && cut(1, j, 2, k) && cut(0, i, 2, k)) {
      const way: V3 = [i ? 1 : -1, j ? 1 : -1, k ? 1 : -1], c: V3 = [end(0, i), end(1, j), end(2, k)], q = ring([0, 1, 2].map(a => c.map((v, x) => x === a ? v : v - b * way[x]) as V3), way, e), n: V3 = [(tx * way[0] + nx * way[2]) * 0.577, way[1] * 0.577, (tz * way[0] + nz * way[2]) * 0.577];
      const [r0, r1, r2] = q.map(v => this.vertex(...at(v), ...n, e)); this.tri(r0, r1, r2);
    }
  }
  /** A section drawn along a path. The path is in the plane of `at` (default: the ground, in the city's metres), the
   *  section's x goes out from it and its y along the frame's third axis. `m` may differ for each span of the section. */
  sweep(path: Rail, section: Rail, m: Look | ((span: number) => Look), { at = LEVEL, cavity, ...o }: SweepOptions & { at?: Frame; /** One value, or by the height on the section. */ cavity?: number | ((y: number) => number) } = {}) {
    if (path.points.length < 2) return;
    const s = sweep(path, section, o), { o: c, x, y, z } = at, base = this.pos.length / 3, P = s.position, N = s.normal, turn = (x[1] * y[2] - x[2] * y[1]) * z[0] + (x[2] * y[0] - x[0] * y[2]) * z[1] + (x[0] * y[1] - x[1] * y[0]) * z[2] > 0;
    for (let i = 0; i < P.length; i += 3) {
      const k = typeof m === "function" ? m(s.span[i / 3]) : m, g = (q: ArrayLike<number>, e: number, d: number) => q[i] * x[e] + q[i + 2] * y[e] + q[i + 1] * z[e] + d;
      this.vertex(g(P, 0, c[0]), g(P, 1, c[1]), g(P, 2, c[2]), g(N, 0, 0), g(N, 1, 0), g(N, 2, 0), k, typeof cavity === "function" ? cavity(P[i + 1]) : cavity);
    }
    // Sections are made with their third axis up between the other two; a frame of the other hand turns the faces.
    for (let i = 0; i < s.index.length; i += 3) { const [a, b, d] = s.index.subarray(i, i + 3); if (turn) this.idx.push(base + a, base + d, base + b); else this.idx.push(base + a, base + b, base + d); }
  }
  /** A plate with rounded corners in a frame: `w` by `h` round (u, v), from depth `d0` to `d1`, its front edge rounded by `e`. */
  plate(at: Frame, u: number, v: number, w: number, h: number, d0: number, d1: number, r: number, e: number, m: Look, front: Look | null = m) {
    const outline = rail([[u - w / 2, v - h / 2], [u - w / 2, v + h / 2], [u + w / 2, v + h / 2], [u + w / 2, v - h / 2]], { closed: true, radius: r, tolerance: 0.001 });
    this.sweep(outline, rail([[-e * 2.2, d1], [0, d1], [0, d0]], { radius: e, tolerance: 0.0008 }), m, { at });
    if (front) this.face(at, outline, -e * 2.2, d1, front);
    return outline;
  }
  /** Fills a closed path, `w` metres outside of it, at depth `d`. */
  face(at: Frame, path: Rail, w: number, d: number, m: Look, uv?: (x: number, y: number) => [number, number]) {
    const { o: c, x, y, z } = at, list: [number, number][] = []; for (const p of path.points) { const [qx, qy] = beside(p, w), q: [number, number] = [qx, qy], l = list[list.length - 1]; if (!l || Math.hypot(q[0] - l[0], q[1] - l[1]) > 1e-6) list.push(q); }
    if (list.length > 2 && Math.hypot(list[0][0] - list[list.length - 1][0], list[0][1] - list[list.length - 1][1]) < 1e-6) list.pop();
    const t = earcut(list.flat()), base = this.pos.length / 3;
    for (const [a, b] of list) { const [u, v] = uv?.(a, b) ?? [0, 0]; this.vertex(c[0] + a * x[0] + b * y[0] + d * z[0], c[1] + a * x[1] + b * y[1] + d * z[1], c[2] + a * x[2] + b * y[2] + d * z[2], z[0], z[1], z[2], m, undefined, undefined, u, v); }
    const X = (i: number) => base + i; for (let i = 0; i < t.length; i += 3) { const [a, b, e] = [list[t[i]], list[t[i + 1]], list[t[i + 2]]], n = (b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0]), hand = (x[1] * y[2] - x[2] * y[1]) * z[0] + (x[2] * y[0] - x[0] * y[2]) * z[1] + (x[0] * y[1] - x[1] * y[0]) * z[2]; if (n * hand > 0) this.idx.push(X(t[i]), X(t[i + 1]), X(t[i + 2])); else this.idx.push(X(t[i]), X(t[i + 2]), X(t[i + 1])); }
  }
  /** A beam with rounded edges from a to c, `w` wide and `h` high about its middle. */
  beam(a: V3, c: V3, w: number, h: number, m: Look, r = Math.min(0.012, w * 0.2, h * 0.2)) {
    const z = unit([c[0] - a[0], c[1] - a[1], c[2] - a[2]]), L = Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]); if (L < 1e-4) return;
    const x = Math.abs(z[1]) > 0.98 ? [1, 0, 0] as V3 : unit([-z[2], 0, z[0]]), y: V3 = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], line = rail([[-w / 2, -h / 2], [-w / 2, h / 2], [w / 2, h / 2], [w / 2, -h / 2]], { closed: true, radius: r, tolerance: 0.001 });
    this.sweep(line, rail([[-r, L], [0, L - r], [0, r], [-r, 0]]), m, { at: { o: a, x, y, z } }); this.face({ o: a, x, y, z }, line, -r, L, m); this.face({ o: a, x: [-x[0], -x[1], -x[2]], y, z: [-z[0], -z[1], -z[2]] }, line, -r, 0, m);
  }
  /** A stone from a to c, set in the ground: its middle line at the top, `w` wide, `deep` down, its upper edges cut by `e`. `cuts`: which way its ends are cut, for those
   *  in a bend: half a stone across, for a width of 1. */
  stone(a: V3, c: V3, w: number, deep: number, m: Look, e = 0.012, cuts?: [[number, number], [number, number]]) {
    const l = Math.hypot(c[0] - a[0], c[2] - a[2]); if (l < 0.01) return; const N: [number, number] = [-(c[2] - a[2]) / l / 2, (c[0] - a[0]) / l / 2], k = 1 - 2 * e / w, p = (q: V3, s: number, y: number): V3 => { const [nx, nz] = cuts?.[q === a ? 0 : 1] ?? N; return [q[0] + nx * w * s, q[1] + y, q[2] + nz * w * s]; }, worn: Look = { ...m, edge: 150 }, low: Look = { ...m, cavity: 34 };
    this.quad(p(c, -1, -deep), p(a, -1, -deep), p(a, -1, -e), p(c, -1, -e), low); this.quad(p(c, -1, -e), p(a, -1, -e), p(a, -k, 0), p(c, -k, 0), worn); this.quad(p(c, -k, 0), p(a, -k, 0), p(a, k, 0), p(c, k, 0), m); this.quad(p(c, k, 0), p(a, k, 0), p(a, 1, -e), p(c, 1, -e), worn); this.quad(p(c, 1, -e), p(a, 1, -e), p(a, 1, -deep), p(c, 1, -deep), low);
    this.quad(p(a, -1, -deep), p(a, 1, -deep), p(a, 1, -e), p(a, -1, -e), low); this.quad(p(c, 1, -deep), p(c, -1, -deep), p(c, -1, -e), p(c, 1, -e), low); this.quad(p(a, -1, -e), p(a, 1, -e), p(a, k, 0), p(a, -k, 0), worn); this.quad(p(c, 1, -e), p(c, -1, -e), p(c, -k, 0), p(c, k, 0), worn);
  }
  /** A course of stones along a line, one to each piece of it, that meet in its bends. */
  course(line: V3[], w: number, deep: number, m: (i: number) => Look, joint = 0.004) {
    const across = (i: number, j: number): [number, number] => { const l = Math.hypot(line[j][0] - line[i][0], line[j][2] - line[i][2]) || 1; return [-(line[j][2] - line[i][2]) / l, (line[j][0] - line[i][0]) / l]; }, n = line.length - 1;
    const cut = line.map((_, i): [number, number] => { const a = across(Math.max(0, i - 1), Math.max(1, i)), b = across(Math.min(n - 1, i), Math.min(n, i + 1)), x = a[0] + b[0], z = a[1] + b[1], q = Math.max(0.6, x * x + z * z); return [x / q, z / q]; });
    for (let i = 0; i < n; i++) { const a = line[i], c = line[i + 1], l = Math.hypot(c[0] - a[0], c[2] - a[2]), t = joint / 2 / Math.max(l, 0.02), at = (t: number): V3 => [a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t, a[2] + (c[2] - a[2]) * t]; this.stone(at(t), at(1 - t), w, deep, m(i), 0.012, [cut[i], cut[i + 1]]); }
  }
  /** A pipe or bar with a round section through points, its bends rounded: brackets, neon, handrails. */
  bar(points: V3[], r: number, m: Look, sides = 7) {
    let last = -1; const n = points.length; let side: V3 = [0, 1, 0];
    for (let i = 0; i < n; i++) {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(n - 1, i + 1)], t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); if (!i) side = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      const d = side[0] * t[0] + side[1] * t[1] + side[2] * t[2]; side = unit([side[0] - t[0] * d, side[1] - t[1] * d, side[2] - t[2] * d]);
      const w: V3 = [t[1] * side[2] - t[2] * side[1], t[2] * side[0] - t[0] * side[2], t[0] * side[1] - t[1] * side[0]], at = this.pos.length / 3, p = points[i];
      for (let k = 0; k < sides; k++) { const c = Math.cos(k / sides * 2 * Math.PI), s = Math.sin(k / sides * 2 * Math.PI), q: V3 = [side[0] * c + w[0] * s, side[1] * c + w[1] * s, side[2] * c + w[2] * s]; this.vertex(p[0] + q[0] * r, p[1] + q[1] * r, p[2] + q[2] * r, ...q, m); }
      if (last >= 0) for (let k = 0; k < sides; k++) { const e = (k + 1) % sides; this.idx.push(last + k, last + e, at + e, last + k, at + e, at + k); }
      last = at;
    }
  }
  /** A flat polygon at any slope: rings of (x, y, z), the outline first. Drawn facing up. */
  sheet(rings: Float32Array[], m: Look, lift = 0, /** Seen from below. */ under = false) {
    const flat: number[] = [], holes: number[] = [], y: number[] = [];
    for (const [r, ring] of rings.entries()) { if (r) holes.push(flat.length / 2); for (let i = 0; i < ring.length; i += 3) { flat.push(ring[i], ring[i + 2]); y.push(ring[i + 1] + lift); } }
    const t = earcut(flat, holes);
    if (!t.length) return;
    // Newell's normal, over the outline.
    let nx = 0, ny = 0, nz = 0; const q = rings[0], n = q.length;
    for (let i = 0; i < n; i += 3) { const j = (i + 3) % n; nx += (q[i + 1] - q[j + 1]) * (q[i + 2] + q[j + 2]); ny += (q[i + 2] - q[j + 2]) * (q[i] + q[j]); nz += (q[i] - q[j]) * (q[i + 1] + q[j + 1]); }
    const l = Math.hypot(nx, ny, nz) || 1, s = ny < 0 !== under ? -1 : 1; nx *= s / l; ny *= s / l; nz *= s / l;
    const base = this.pos.length / 3;
    for (let i = 0; i < y.length; i++) this.vertex(flat[i * 2], y[i], flat[i * 2 + 1], nx, ny, nz, m);
    for (let i = 0; i < t.length; i += 3) { const [a, b, c] = [t[i], t[i + 1], t[i + 2]], up = (flat[b * 2 + 1] - flat[a * 2 + 1]) * (flat[c * 2] - flat[a * 2]) - (flat[b * 2] - flat[a * 2]) * (flat[c * 2 + 1] - flat[a * 2 + 1]); if (up > 0 !== under) this.idx.push(base + a, base + b, base + c); else this.idx.push(base + a, base + c, base + b); }
  }
  /** A cable or pipe with few sides, along a line of points. */
  wire(points: V3[], r: number, m: Look, sides = 3) {
    let last = -1;
    for (const [i, p] of points.entries()) {
      const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, sx = -dz / l, sz = dx / l, at = this.pos.length / 3;
      for (let k = 0; k < sides; k++) { const c = Math.cos(k / sides * 2 * Math.PI), s = Math.sin(k / sides * 2 * Math.PI); this.vertex(p[0] + sx * c * r, p[1] + s * r, p[2] + sz * c * r, sx * c, s, sz * c, m); }
      if (last >= 0) for (let k = 0; k < sides; k++) { const n = (k + 1) % sides; this.idx.push(last + k, at + n, last + n, last + k, at + k, at + n); }
      last = at;
    }
  }
  put(piece: string, x: number, y: number, z: number, turn = 0, o: { s?: number; sx?: number; sy?: number; sz?: number; tint?: number; seed?: number } = {}) {
    const s = o.s ?? 1, kin = KIN[piece]; if (kin) { const k = Math.floor(fraction(Math.sin(x * 12.9898 + z * 78.233 + y * 3.71) * 43758.5453) * kin); if (k) piece = `${piece.replace(/\d$/, "")}${k + 1}`; }
    this.placed.push({ piece, x: x - this.ox, y, z: z - this.oz, turn, sx: o.sx ?? s, sy: o.sy ?? s, sz: o.sz ?? s, tint: o.tint ?? 0xffffff, seed: o.seed ?? fraction(x * 0.371 + z * 0.713 + y * 0.193) });
  }
  /** All of it, or what is seen from afar: without the rooms, and joints as the walls that they are in. */
  mesh(near = true): MeshData {
    let index = this.idx; const surf = Uint8Array.from(this.surf), paint = Uint8Array.from(this.paint);
    if (!near) { index = []; let at = 0; for (const [a, b] of [...this.rooms, [this.idx.length, this.idx.length]]) { for (let i = at; i < a; i++) index.push(this.idx[i]); at = b; } for (const [i, m] of this.afar) { surf.set([...m.tint, m.layer], i * 4); paint.set([m.rough, 10, 0, m.extra], i * 4); } }
    return { position: Float32Array.from(this.pos), normal: Float32Array.from(this.nor), uv: Float32Array.from(this.uv), surf, paint, index: Uint32Array.from(index) };
  }
}
/** Where a flat drawing lies: its origin, right, up, and the way that it faces. */
export type Frame = { o: V3; x: V3; y: V3; z: V3 };
const LEVEL: Frame = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 0, 1], z: [0, 1, 0] };
export const raise = (y: number): Frame => ({ ...LEVEL, o: [0, y, 0] });
const unit = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export const fraction = (v: number) => v - Math.floor(v);

/** Several meshes as one. */
export function concat(parts: MeshData[]): MeshData {
  let n = 0, k = 0;
  for (const p of parts) { n += p.position.length / 3; k += p.index.length; }
  const out = { position: new Float32Array(n * 3), normal: new Float32Array(n * 3), uv: new Float32Array(n * 2), surf: new Uint8Array(n * 4), paint: new Uint8Array(n * 4), index: new Uint32Array(k) };
  let v = 0, i = 0;
  for (const p of parts) {
    out.position.set(p.position, v * 3); out.normal.set(p.normal, v * 3); if (p.uv) out.uv.set(p.uv, v * 2); if (p.surf) out.surf.set(p.surf, v * 4); if (p.paint) out.paint.set(p.paint, v * 4);
    for (let j = 0; j < p.index.length; j++) out.index[i + j] = p.index[j] + v;
    v += p.position.length / 3; i += p.index.length;
  }
  return out;
}
/** The glass of a building, 0 … 1, by the colour of its frames: the shader of the kit's own parts says the same (src/material.ts). */
export const glassOf = (tint: number) => { const [r, g, b] = [tint >> 16 & 255, tint >> 8 & 255, tint & 255].map(v => (v / 255) ** 2.2); return fraction(r * 173.1 + g * 91.7 + b * 57.3); };
/** What a pane that is no part of the kit says of who is behind it (behind.ts) and of its glass, in the bytes of its vertices. */
export const seated = (seed: number, make: number) => { const v = Math.round(seed * 65535); return { extra: (v >> 12) << 4 | (v & 255) >> 4, cavity: (v >> 8 & 15) * 16 + 8, edge: Math.round(make * 255) }; };
/** A part of the kit where it stands: moved, tinted, its panes given the instance's seed. */
export function placedMesh(m: MeshData, p: Placed): MeshData {
  const n = m.position.length / 3, position = new Float32Array(n * 3), normal = new Float32Array(n * 3), surf = m.surf!.slice(), paint = m.paint!.slice(), c = Math.cos(p.turn), s = Math.sin(p.turn), [gx, gz] = p.slope ?? [0, 0];
  const uv = m.uv?.slice() ?? new Float32Array(n * 2), pane = seated(p.seed, glassOf(p.tint)), lin = (v: number) => (v / 255) ** 2.2, t = [p.tint >> 16 & 255, p.tint >> 8 & 255, p.tint & 255].map(lin);
  for (let i = 0; i < n; i++) {
    const x = m.position[i * 3] * p.sx, y = m.position[i * 3 + 1] * p.sy, z = m.position[i * 3 + 2] * p.sz;
    const X = x * c + z * s, Z = z * c - x * s; position[i * 3] = p.x + X; position[i * 3 + 1] = p.y + y + gx * X + gz * Z; position[i * 3 + 2] = p.z + Z;
    const a = m.normal[i * 3] / p.sx, b = m.normal[i * 3 + 1] / p.sy, d = m.normal[i * 3 + 2] / p.sz, N = a * c + d * s - gx * b, M = d * c - a * s - gz * b, l = Math.hypot(N, b, M) || 1;
    normal[i * 3] = N / l; normal[i * 3 + 1] = b / l; normal[i * 3 + 2] = M / l;
    const layer = surf[i * 4 + 3];
    if (layer >= 128) { surf[i * 4 + 3] = layer - 128; for (let k = 0; k < 3; k++) surf[i * 4 + k] = Math.round((lin(surf[i * 4 + k]) * t[k]) ** (1 / 2.2) * 255); }
    if (surf[i * 4 + 3] === GLASS) { paint[i * 4 + 1] = pane.cavity; paint[i * 4 + 2] = pane.edge; paint[i * 4 + 3] = pane.extra; uv[i * 2] = m.position[i * 3]; uv[i * 2 + 1] = m.position[i * 3 + 1]; }
    else if (surf[i * 4 + 3] === 43) paint[i * 4 + 3] = Math.round(p.seed * 255);
  }
  return { position, normal, surf, paint, index: m.index, uv };
}
