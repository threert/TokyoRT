// What gives a front its depth: panels in relief, friezes, pilasters and what they carry, screens before the glass, iron work.
// Panels repeat without a seam in both directions; a wall takes as many as it has room for. x runs along the wall, y up, z out
// of it, the origin is in the middle of the lower edge.
import { blend, box, custom, cylinder, ellipsoid, polygon, rect, rounded, sphere, torus, tube, union, type Field, type Vec3 } from "@threert/sculpt";
import type { MeshData } from "@threert/three/virtual";
import { P, matOf } from "../mats.ts";
import type { Piece } from "./index.ts";

type Height = (x: number, y: number) => number;
const { PI, abs, atan2, cos, floor, hypot, max, min, sin, sqrt } = Math;
const mod = (a: number, n: number) => ((a % n) + n) % n, saw = (v: number) => abs(mod(v, 1) - 0.5) * 2, ease = (a: number, b: number, v: number) => { const t = min(1, max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (i: number, j: number, k = 0) => { let h = (i * 374761393 + j * 668265263 + k * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** A panel `w` by `h` whose face is `z(x, y)` metres out of the wall. The function repeats by itself with the panel's size. */
function panel(w: number, h: number, z: Height, mat = P.tintStone, step = 0.006): Piece {
  return { size: [w, h], mesh: (): MeshData => {
    const nx = Math.round(w / step), ny = Math.round(h / step), N = (nx + 1) * (ny + 1), m = matOf(mat), pos: number[] = [], nor: number[] = [], paint: number[] = [], idx: number[] = [], R = 0.025, e = step * 0.75, ring = Array.from({ length: 8 }, (_, i) => [cos(i / 4 * PI) * R, sin(i / 4 * PI) * R]);
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const x = i / nx * w, y = j / ny * h, c = z(x, y), dx = (z(x + e, y) - z(x - e, y)) / (2 * e), dy = (z(x, y + e) - z(x, y - e)) / (2 * e), l = hypot(dx, dy, 1); let mean = 0; for (const [a, b] of ring) mean += z(x + a, y + b) / 8;
      pos.push(x - w / 2, y, c); nor.push(-dx / l, -dy / l, 1 / l); paint.push(m.rough, Math.round(255 * min(0.85, max(0, (mean - c) / 0.016))), Math.round(255 * min(0.7, max(0, (c - mean) / 0.014))), m.extra);
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 2, d = a + nx + 1; if ((i + j) % 2) idx.push(a, b, c, a, c, d); else idx.push(a, b, d, b, c, d); }
    // Its sides go back into the wall.
    const side = (list: number[], n: Vec3) => { const at = pos.length / 3; for (const i of list) for (const back of [0, 1]) { pos.push(pos[i * 3], pos[i * 3 + 1], back ? -0.01 : pos[i * 3 + 2]); nor.push(...n); paint.push(m.rough, 0, 0, m.extra); } for (let k = 0; k + 1 < list.length; k++) { const a = at + k * 2; idx.push(a, a + 1, a + 3, a, a + 3, a + 2); } };
    const row = (j: number) => Array.from({ length: nx + 1 }, (_, i) => j * (nx + 1) + i), col = (i: number) => Array.from({ length: ny + 1 }, (_, j) => j * (nx + 1) + i); side(row(0), [0, -1, 0]); side(row(ny).reverse(), [0, 1, 0]); side(col(0).reverse(), [-1, 0, 0]); side(col(nx), [1, 0, 0]);
    void N; const n = pos.length / 3, surf = new Uint8Array(n * 4); for (let i = 0; i < n; i++) surf.set([...m.tint, m.layer], i * 4);
    return { position: Float32Array.from(pos), normal: Float32Array.from(nor), surf, paint: Uint8Array.from(paint), index: Uint32Array.from(idx) };
  } };
}

// ---- patterns

/** Half-round ribs. */
const rib = (pitch: number, d: number): Height => x => { const u = mod(x, pitch) / pitch * 2 - 1; return 0.006 + d * sqrt(max(0, 1 - u * u)); };
/** Hollows with a fillet between two. */
const flute = (pitch: number, d: number): Height => x => { const u = (mod(x, pitch) / pitch * 2 - 1) / 0.84; return 0.008 + d - d * sqrt(max(0, 1 - u * u)); };
const pyramid = (s: number, d: number): Height => (x, y) => 0.006 + d * min(saw(x / s + y / s), saw(x / s - y / s), 0.82);
const wave = (d: number): Height => (x, y) => 0.006 + d * (0.5 + 0.5 * sin(2 * PI * (y / 0.15 + 0.32 * sin(2 * PI * x / 0.6))));
/** Folded sheet. */
const fold = (s: number, d: number): Height => x => 0.004 + d * saw(x / s);
/** 青海波: rings of the sea, one row before the other. */
const seigaiha: Height = (x, y) => { const R = 0.2, row = 0.1; for (let j = floor((y - R) / row); j <= floor(y / row); j++) { const cy = j * row, cx = (Math.round(x / (2 * R) - (mod(j, 2) ? 0.5 : 0)) + (mod(j, 2) ? 0.5 : 0)) * 2 * R, d = hypot(x - cx, y - cy); if (y >= cy - 1e-9 && d < R) { const k = d / R * 4, f = mod(k, 1); return 0.008 + 0.02 * ease(0.06, 0.2, f) * ease(1.0, 0.86, f) + 0.012 * (1 - d / R); } } return 0.004; };
/** Lines of a lattice of triangles with sides `s`, and those from the middle of each to its corners: 麻の葉. */
const asanoha = (s: number, d: number): Height => (x, y) => {
  const h = s * sqrt(3) / 2, r = floor(y / h), fy = y - r * h, ox = mod(r, 2) ? s / 2 : 0, u = mod(x - ox, s) ; let P0: [number, number], P1: [number, number], P2: [number, number];
  // The triangle that points up or the two halves that point down.
  if (fy < h - abs(u - s / 2) / (s / 2) * h) { P0 = [0, 0]; P1 = [s, 0]; P2 = [s / 2, h]; } else if (u < s / 2) { P0 = [-s / 2, h]; P1 = [s / 2, h]; P2 = [0, 0]; } else { P0 = [s / 2, h]; P1 = [s * 1.5, h]; P2 = [s, 0]; }
  const M: [number, number] = [(P0[0] + P1[0] + P2[0]) / 3, (P0[1] + P1[1] + P2[1]) / 3], line = (a: [number, number], b: [number, number]) => { const vx = b[0] - a[0], vy = b[1] - a[1], t = min(1, max(0, ((u - a[0]) * vx + (fy - a[1]) * vy) / (vx * vx + vy * vy))); return hypot(u - a[0] - vx * t, fy - a[1] - vy * t); };
  const e = min(line(P0, P1), line(P1, P2), line(P2, P0), line(M, P0), line(M, P1), line(M, P2)); return 0.006 + d * ease(0.022, 0.009, e);
};
/** 亀甲: a hexagon in a hexagon. */
const kikko = (s: number, d: number): Height => (x, y) => { const v = s * sqrt(3), cell = (ox: number, oy: number) => { const a = mod(x - ox + s / 2, s) - s / 2, b = mod(y - oy + v / 2, v) - v / 2; return max(abs(a), abs(a) * 0.5 + abs(b) * sqrt(3) / 2); }, k = min(cell(0, 0), cell(s / 2, v / 2)) / (s / 2); return 0.006 + d * (ease(0.97, 0.9, k) * 0.6 + ease(0.66, 0.58, k) * 0.4 - ease(0.36, 0.28, k) * 0.35); };
/** Bricks that stand out by different amounts. */
const blocks = (w: number, h: number, nx: number, ny: number, d: number): Height => (x, y) => { const j = floor(y / h), u = x / w + (mod(j, 2) ? 0.5 : 0), i = floor(u), a = mod(u, 1) * w, b = mod(y, h), e = min(a, w - a, b, h - b); return 0.004 + ease(0.003, 0.01, e) * (0.012 + d * floor(hash(mod(i, nx), mod(j, ny)) * 4) / 3); };
/** A framed panel sunk into the stone, a pillow in it, a flower in the middle. */
const coffer: Height = (x, y) => { const a = mod(x, 0.6), b = mod(y, 0.9), e = min(a, 0.6 - a, b, 0.9 - b), r = hypot(a - 0.3, b - 0.45), t = atan2(b - 0.45, a - 0.3), petal = r < 0.115 ? 0.022 * (0.55 + 0.45 * cos(8 * t)) * ease(0.115, 0.085, r) * ease(0.012, 0.045, r) + 0.02 * ease(0.03, 0.012, r) : 0; return 0.008 + 0.034 * ease(0.062, 0.046, e) + 0.012 * ease(0.066, 0.07, e) * ease(0.092, 0.08, e) + 0.014 * ease(0.125, 0.15, e) * (r < 0.16 ? ease(0.14, 0.16, r) : 1) + petal; };
/** Fans in rows, their rays between two rims. */
const fans: Height = (x, y) => { const W = 0.6, H = 0.45; for (const j of [floor(y / H) - 1, floor(y / H)]) { const cx = (Math.round(x / W - (mod(j, 2) ? 0.5 : 0)) + (mod(j, 2) ? 0.5 : 0)) * W, cy = j * H, a = x - cx, b = y - cy, r = hypot(a, b * 0.72); if (b >= 0 && r < W / 2) { const t = atan2(b * 0.72, a), k = r / (W / 2); return 0.006 + 0.01 * (1 - k) + ease(0.99, 0.95, k) * (k > 0.86 ? 0.03 : k < 0.2 ? 0.034 : 0.026 * abs(sin(t * 8)) * ease(0.2, 0.28, k) * ease(0.86, 0.8, k)); } } return 0.004; };

// ---- bands, 0.3 m high

const beads = (x: number, y: number, r: number, pitch: number) => { const u = mod(x, pitch) - pitch / 2; return sqrt(max(0, r * r - u * u - y * y)); };
/** Teeth under a cornice, between a row of beads and a round. */
const dentil: Height = (x, y) => y > 0.255 ? 0.075 : y > 0.13 ? 0.02 + 0.048 * ease(0.0, 0.004, mod(x, 0.12) - 0.018) * ease(0.106, 0.102, mod(x, 0.12)) * ease(0.13, 0.136, y) * ease(0.255, 0.249, y) : y > 0.08 ? 0.014 + beads(x, y - 0.105, 0.018, 0.04) : 0.008 + 0.022 * sqrt(max(0, 1 - ((y - 0.04) / 0.038) ** 2));
const KEY = ["1111111", "1000000", "1011111", "1010001", "1010101", "1011101", "1000001"];
const meander: Height = (x, y) => y < 0.03 || y > 0.27 ? 0.03 : y < 0.045 || y > 0.255 ? 0.008 : (() => { const c = 0.03, i = floor(mod(x, 0.24) / c), j = floor((0.255 - y) / c); return i > 6 ? (j === 0 || j === 6 ? 0.026 : 0.008) : KEY[j]?.[i] === "1" ? 0.026 : 0.008; })();
/** Leaves on a stalk that swings from side to side. */
const tendril: Height = (x, y) => { if (y < 0.022 || y > 0.278) return 0.028; const v = y - 0.15, s = 0.055 * sin(2 * PI * x / 0.6); let z = 0.006 + 0.016 * ease(0.013, 0.004, abs(v - s) / sqrt(1 + (0.055 * 2 * PI / 0.6 * cos(2 * PI * x / 0.6)) ** 2)); for (let k = 0; k < 4; k++) { const side = k % 2 ? 1 : -1, px = (k + 0.5) * 0.15, a = mod(x - px + 0.3, 0.6) - 0.3, b = v + side * 0.045, t = side * 0.9, u = a * cos(t) - b * sin(t), w = a * sin(t) + b * cos(t), l = (u / 0.075) ** 2 + (w / (0.034 * (1 - u * 5))) ** 2; if (l < 1) z = max(z, 0.008 + 0.024 * sqrt(1 - l) - 0.007 * ease(0.005, 0.0, abs(w)) * ease(1, 0.6, l)); } return z; };

// ---- what is carved in the round

/** A pilaster's head: rounds, a collar of leaves, the slab on top. */
const cap = (() => { const w = 0.5, d = 0.1, leaf = (x: number, s: number) => blend(0.008, ellipsoid(0.056 * s, 0.1 * s, 0.02).turn("x", 0.12).at(x, 0.2, d + 0.012), ellipsoid(0.042 * s, 0.024 * s, 0.03).at(x, 0.288, d + 0.04), tube([[x, 0.12, d + 0.03], [x, 0.2, d + 0.036], [x, 0.27, d + 0.044]], 0.006), ...[-1, 1].flatMap(e => [0.15, 0.19, 0.23].map(y => tube([[x, y, d + 0.031], [x + e * 0.045 * s, y + 0.03, d + 0.012]], 0.004)))); return union(blend(0.015, box(w, 0.5, d, 0.004).at(0, 0.25, d / 2), box(w + 0.05, 0.05, d + 0.035, 0.022).at(0, 0.06, (d + 0.035) / 2), box(w + 0.03, 0.03, d + 0.02, 0.012).at(0, 0.115, (d + 0.02) / 2)), ...[-0.18, -0.06, 0.06, 0.18].map(x => leaf(x, 1)), ...[-0.12, 0, 0.12].map(x => leaf(x, 0.8).at(0, 0.07, -0.004)), box(w + 0.16, 0.07, d + 0.1, 0.012).at(0, 0.45, (d + 0.1) / 2), box(w + 0.1, 0.06, d + 0.065, 0.02).at(0, 0.39, (d + 0.065) / 2)).paint(P.tintStone); })();
const base = union(box(0.68, 0.2, 0.19, 0.008).at(0, 0.1, 0.095), box(0.65, 0.07, 0.175, 0.034).at(0, 0.235, 0.0875), box(0.58, 0.035, 0.14, 0.004).at(0, 0.285, 0.07), box(0.6, 0.05, 0.15, 0.024).at(0, 0.325, 0.075), box(0.5, 0.05, 0.1, 0.002).at(0, 0.375, 0.05)).paint(P.tintStone);
/** A scroll that carries a cornice or a balcony. */
const bracket = (() => {
  const body = polygon([[0, 0], [0.05, 0], [0.09, 0.05], [0.1, 0.13], [0.16, 0.2], [0.26, 0.25], [0.32, 0.3], [0.32, 0.42], [0, 0.42]]).round(0.012).extrude(0.15, { r: 0.008 }).turn("y", -PI / 2), roll = (z: number, y: number, r: number) => union(cylinder(r, 0.17, { axis: "x", r: 0.006 }), torus(r * 0.62, r * 0.13, "x").at(0.085, 0, 0), torus(r * 0.62, r * 0.13, "x").at(-0.085, 0, 0), sphere(r * 0.26).at(0.085, 0, 0), sphere(r * 0.26).at(-0.085, 0, 0)).at(0, y, z);
  return union(blend(0.02, body, roll(0.24, 0.31, 0.075), roll(0.055, 0.07, 0.05)), box(0.2, 0.045, 0.37, 0.008).at(0, 0.44, 0.175), box(0.03, 0.2, 0.02, 0.009).turn("x", -0.75).at(0, 0.18, 0.16)).paint(P.tintStone);
})();
const keystone = union(polygon([[-0.1, 0], [0.1, 0], [0.15, 0.42], [-0.15, 0.42]]).extrude(0.11, { r: 0.012 }).at(0, 0, 0.05), polygon([[-0.06, 0.05], [0.06, 0.05], [0.095, 0.35], [-0.095, 0.35]]).extrude(0.03, { r: 0.008 }).at(0, 0, 0.115), box(0.36, 0.05, 0.16, 0.01).at(0, 0.44, 0.07)).paint(P.tintStone);
const rosette = union(cylinder(0.24, 0.03, { axis: "z", r: 0.01 }).at(0, 0, 0.015), torus(0.215, 0.022, "z").at(0, 0, 0.03), sphere(0.042).at(0, 0, 0.045), ...Array.from({ length: 8 }, (_, i) => { const a = i / 8 * 2 * PI; return ellipsoid(0.068, 0.034, 0.022).turn("z", a).at(cos(a) * 0.115, sin(a) * 0.115, 0.036); })).at(0, 0.24, 0).paint(P.tintStone);

// ---- screens and iron, on brackets before the wall

/** 七宝: rings that share their quarters, cast in one piece. */
const shippo = custom((x, y, z) => { const s = 0.3, R = s / sqrt(2), a = mod(x + s / 2, s) - s / 2, b = mod(y - 0.6 + s / 2, s) - s / 2; let d = 1; for (const [i, j] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) d = min(d, abs(hypot(a - i * s, b - j * s) - R)); d -= 0.02; return max(min(d, min(0.6 - abs(x), 0.6 - abs(y - 0.6)) - 0.03), abs(z - 0.09) - 0.032, abs(x) - 0.6, abs(y - 0.6) - 0.6); }, [-0.61, -0.01, 0.05, 0.61, 1.21, 0.13]).paint(P.tintConcrete);
const arms = (w: number, ys: number[], to: number) => ys.flatMap(y => [-1, 1].map(s => box(0.035, 0.06, to, 0.003).at(s * w * 0.35, y, to / 2).paint(P.galvanised)));
/** Blades of aluminium that lie flat, one over the other. */
const louvre = union(polygon([[0, 0.0], [0.12, 0.05], [0.125, 0.045], [0.008, -0.006], [0.006, -0.05], [0, -0.05]]).extrude(1.2).turn("y", -PI / 2).repeat("y", 0.15, 6).at(0, 0.45, 0.16).paint(P.tintMetal), ...[-0.42, 0.42].map(x => box(0.05, 0.9, 0.06, 0.003).at(x, 0.45, 0.15).paint(P.tintMetal)), ...arms(1.2, [0.45], 0.14));
/** Upright bars, every third of them deeper. */
const slat = union(box(0.04, 0.9, 0.09, 0.004).repeat("x", 0.12, 10).at(0, 0.45, 0.2).paint(P.tint), box(0.045, 0.9, 0.16, 0.004).repeat("x", 0.36, 3).at(0.06, 0.45, 0.235).paint(P.tint), box(1.2, 0.04, 0.05, 0.002).at(0, 0.45, 0.135).paint(P.galvanised), ...arms(1.2, [0.45], 0.12));
/** Expanded metal in a frame. */
const mesh = union(custom((x, y, z) => { const u = x / 0.1, v = (y - 0.45) / 0.05, a = mod(u + v, 2) - 1, b = mod(u - v, 2) - 1, k = 0.0447, d = min(abs(abs(a) - 1), abs(abs(b) - 1)) * k; return max(d - 0.0045, abs(z - 0.15 - 0.012 * sin(PI * (u + v)) * 0.5) - 0.0035, abs(x) - 0.58, abs(y - 0.45) - 0.43) * 0.8; }, [-0.59, 0, 0.13, 0.59, 0.9, 0.17], 1.25).paint(P.tintMetal), rect(1.19, 0.89, 0.004).outline(0.035).extrude(0.05, { r: 0.002 }).at(0, 0.45, 0.15).paint(P.tintMetal), ...arms(1.2, [0.2, 0.7], 0.13));
/** A railing of wrought iron: bars between two scrolls, a ring over each pair. */
const iron = (() => {
  const curl = (x: number, y: number, r: number, from: number, dir: number, turns = 1.4): Vec3[] => Array.from({ length: 22 }, (_, i) => { const t = i / 21, a = from + dir * turns * 2 * PI * t, q = r * (1 - 0.78 * t); return [x + cos(a) * q, y + sin(a) * q, 0]; }), parts: Field[] = [];
  parts.push(box(1.2, 0.028, 0.05, 0.01).at(0, 0.98, 0), box(1.2, 0.02, 0.024, 0.003).at(0, 0.84, 0), box(1.2, 0.022, 0.028, 0.003).at(0, 0.08, 0), torus(0.055, 0.007, "z").repeat("x", 0.12, 10).at(0, 0.91, 0));
  for (const s of [-1, 1]) { parts.push(tube(curl(s * 0.3 - 0.1, 0.62, 0.095, 0, 1), 0.008), tube(curl(s * 0.3 + 0.1, 0.62, 0.095, PI, -1), 0.008), tube(curl(s * 0.3 - 0.1, 0.3, 0.095, 0, -1), 0.008), tube(curl(s * 0.3 + 0.1, 0.3, 0.095, PI, 1), 0.008), tube([[s * 0.3, 0.09, 0], [s * 0.3, 0.84, 0]], 0.009), sphere(0.022).at(s * 0.3, 0.46, 0), ...[-0.24, 0.24].map(o => tube([[s * 0.3 + o, 0.09, 0], [s * 0.3 + o, 0.84, 0]], 0.008))); }
  return union(parts, box(0.03, 0.98, 0.03, 0.004).at(-0.585, 0.49, 0)).paint(P.tint);
})();
/** A pole with a flag that hangs from a wall, as shops have for a sale. */
const flag = union(tube([[0, 0.1, 0], [0, 0.55, 0.8]], 0.014).paint(P.stainless), sphere(0.024).at(0, 0.55, 0.8).paint(P.stainless), box(0.1, 0.16, 0.02, 0.006).at(0, 0.14, 0.01).paint(P.steel), box(0.008, 1.0, 0.6, 0.003).at(0, -0.12, 0.46).warp("x", (_, y, z) => 0.03 * sin(z * 9 + y * 3), 0.03, 0.35).paint(P.cloth), tube([[0, 0.38, 0.14], [0, 0.38, 0.78]], 0.008).paint(P.stainless));
/** A window with a round head in a panel of the wall's stone, its arch moulded. */
const arch = (() => {
  const w = 1.2, h = 2.1, r = 0.5, sy = 1.5, hole = (g: number, d: number) => union(box((r + g) * 2, sy, d).at(0, sy / 2, 0), cylinder(r + g, d, { axis: "z" }).at(0, sy, 0));
  return union(box(w, h, 0.12).at(0, h / 2, -0.06).cut(hole(0, 1)).paint(P.tintStone), blend(0.004, hole(0.1, 0.05).cut(hole(0.004, 1)).at(0, 0, 0.02), hole(0.075, 0.075).cut(hole(0.035, 1)).at(0, 0, 0.03)).paint(P.tintStone), keystone.scale(0.62).at(0, 1.96, 0.02), hole(0.002, 0.05).cut(hole(-0.05, 1)).at(0, 0, -0.1).paint(P.dark), hole(-0.045, 0.006).at(0, 0, -0.1).paint(P.glass), box(0.035, 2, 0.04).at(0, 1, -0.095).paint(P.dark), box(1, 0.045, 0.045).at(0, sy, -0.095).paint(P.dark), box(1, 0.03, 0.035).at(0, 0.75, -0.095).paint(P.dark), ...[-1, 1].map(s => box(0.022, 0.42, 0.03).turn("z", s * -0.78).at(s * 0.17, sy + 0.17, -0.095).paint(P.dark))).cut(box(4, 1, 4).at(0, -0.5, 0)).cut(box(4, 1, 4).at(0, h + 0.5, 0));
})();
/** Two courses of rusticated stone from the edge at x = 0 inwards. */
function quoin(side: 1 | -1): Piece {
  const stone = (w: number, y: number) => box(w, 0.375, 0.05, 0.012).at(side * w / 2, y, 0.02); return { field: union(stone(0.58, 0.2), stone(0.36, 0.6)).paint(P.tintStone), cell: 0.006, back: true };
}
void rounded;

export const relief: Record<string, Piece> = {
  "relief.rib": panel(1.2, 0.9, rib(0.1, 0.034)), "relief.flute": panel(1.2, 0.9, flute(0.12, 0.034)), "relief.fold": panel(1.2, 0.9, fold(0.3, 0.07), P.tintMetal, 0.0075), "relief.diamond": panel(1.2, 0.9, pyramid(0.3, 0.045), P.tintMetal), "relief.wave": panel(1.2, 0.9, wave(0.03), P.tintStone),
  "relief.seigaiha": panel(1.2, 1.0, seigaiha, P.tintMetal, 0.005), "relief.asanoha": panel(1.2, 0.3 * sqrt(3) * 2, asanoha(0.3, 0.026), P.tintMetal, 0.005), "relief.kikko": panel(1.2, 0.3 * sqrt(3) * 2, kikko(0.3, 0.036), P.tintStone), "relief.block": panel(1.2, 0.9, blocks(0.15, 0.075, 8, 12, 0.036), P.tintStone, 0.005), "relief.coffer": panel(1.2, 0.9, coffer, P.tintStone, 0.005), "relief.fan": panel(1.2, 0.9, fans, P.tintStone, 0.005),
  "frieze.dentil": panel(1.2, 0.3, dentil, P.tintStone, 0.005), "frieze.key": panel(1.2, 0.3, meander, P.tintStone, 0.005), "frieze.leaf": panel(1.2, 0.3, tendril, P.tintStone, 0.004),
  "pilaster.shaft": panel(0.5, 1.0, x => { const u = mod(x, 0.5); return u < 0.03 || u > 0.47 ? 0.1 : 0.1 - 0.024 * sqrt(max(0, 1 - ((mod(u - 0.03, 0.088) / 0.088 * 2 - 1) / 0.8) ** 2)); }, P.tintStone, 0.005), "pilaster.cap": { field: cap, cell: 0.005, size: [0.5, 0.5], back: true }, "pilaster.base": { field: base, cell: 0.005, size: [0.5, 0.4], back: true },
  // Cut stones at a corner, a long one and a short one over it: for the left end of a wall and for the right.
  "quoin.l": quoin(1), "quoin.r": quoin(-1),
  "orn.bracket": { field: bracket, cell: 0.005, back: true }, "orn.key": { field: keystone, cell: 0.005, back: true }, "orn.rosette": { field: rosette, cell: 0.005, back: true },
  "screen.shippo": { field: shippo, cell: 0.006, size: [1.2, 1.2] }, "screen.louvre": { field: louvre, cell: 0.005, size: [1.2, 0.9] }, "screen.slat": { field: slat, cell: 0.005, size: [1.2, 0.9] }, "screen.mesh": { field: mesh, cell: 0.004, size: [1.2, 0.9] },
  "balcony.iron": { field: iron, cell: 0.004, size: [1.2, 1.0] }, "flag.wall": { field: flag, cell: 0.005 }, "win.arch": { field: arch, cell: 0.005, size: [1.2, 2.1], back: true },
};
