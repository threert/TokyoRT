// What stands in shops, seen through the glass: shelves full of goods, fridges, counters, tables, clothes. Made as meshes
// (thousands of small things), y up on y = 0, the front along z. Labels are pieces of the sheets in signs.ts.
import type { MeshData } from "@threert/three/virtual";
import { ellipsoid, blend, cylinder, sphere, tube, union } from "@threert/sculpt";
import { Builder, look, type Look, type V3 } from "../city/build.ts";
import { Dice } from "../city/data.ts";
import { EMISSIVE, POSTERS, SHEETS, SIGN, TINTED, SHOPGLASS, layer } from "../layers.ts";
import { P } from "../mats.ts";
import { menuTicket } from "../menu.ts";
import { COLS, DRINKS, LIST, ROWS, ofKind, type Kind } from "../packs.ts";
import type { Piece } from "./index.ts";

const paint = (hex: number, r = 0.45): Look => look(hex, layer.paint, r), WHITE = paint(0xe4e3dd, 0.4), STEEL = look(0xb9bcbe, layer.metal, 0.35, 0.8), DARK = paint(0x2b2c2e, 0.5), WOOD = look(0x9a7249, layer.wood, 0.55), WALNUT = look(0x5a3d29, layer.wood, 0.5), KRAFT = look(0xb08a5c, layer.plaster, 0.95);
const lamp = (hex: number, power: number): Look => look(hex, EMISSIVE, 0.4, power), tinted = (l: number, r: number): Look => ({ ...look(0xffffff, l, r), layer: l + TINTED });
const HUES = [0xd23b2e, 0xe8a51c, 0xf0d23a, 0x2f8f4a, 0x1d63ad, 0x5fb3d9, 0x6e4aa8, 0xe06a94, 0xf2f0ea, 0xefe6cf, 0x24334d, 0x6b4a30, 0x1c1c1d, 0xa9cf74];
const GRID: Record<keyof typeof SHEETS, [number, number]> = { packs: [8, 6], bottles: [8, 4], spines: [1, 6], covers: [6, 4], menus: [12, 3], notices: [5, 4], packs2: [8, 6], boards: [4, 2], prices: [4, 8] };
export type Sheet = keyof typeof SHEETS;
/** A run of different titles. Use one deck for the whole display, including
 * posters beside it. Only large displays can exhaust a complete deck. */
export function distinctCells(s: Sheet,d: Dice) {
  const [cols,rows]=GRID[s],e=0.002,choices:number[]=[];
  return (): [number,number,number,number]=>{
    if(!choices.length)for(let i=0;i<cols*rows;i++)choices.push(i);
    const k=d.int(choices.length),key=choices[k];
    choices[k]=choices[choices.length-1];
    choices.pop();
    const x=key%cols,y=Math.floor(key/cols);
    return [x/cols+e,y/rows+e,(x+1)/cols-e,(y+1)/rows-e];
  };
}
/** Where a cell of a sheet is, as uv; `n` cells side by side. */
export function cellOf(s: Sheet, d: Dice, n = 1, m = 1): [number, number, number, number] { const [c, r] = GRID[s], i = d.int(Math.max(1, c - n + 1)), j = d.int(Math.max(1, r - m + 1)), e = 0.002; return [i / c + e, j / r + e, (i + n) / c - e, (j + m) / r - e]; }
export const pictured = (k: number, glow = 0, rough = 0.4): Look => ({ ...look(0xffffff, SIGN, rough), extra: Math.round(glow * 255), cavity: k });

/** A box from corner to corner. */
const box = (b: Builder, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: Look, bevel = 0, skip = "") => b.slab([0, 0, 0], 1, 0, x0, x1, y0, y1, z0, z1, m, { bevel, skip });
const front = (b: Builder, x0: number, x1: number, y0: number, y1: number, z: number, m: Look, uv: [number, number, number, number], flip = false) => flip ? b.quad([x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z], m, m.cavity, uv) : b.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], m, m.cavity, uv);
/** A body of revolution: (radius, height) from below; `mat` for each band. */
export function lathe(b: Builder, x: number, y: number, z: number, p: [number, number][], m: Look | ((band: number) => Look), sides = 9) {
  let last = -1;
  for (let i = 0; i < p.length; i++) {
    const a = p[Math.max(0, i - 1)], c = p[Math.min(p.length - 1, i + 1)], dr = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dr, dy) || 1, k = typeof m === "function" ? m(Math.min(i, p.length - 2)) : m, at = b.pos.length / 3;
    for (let s = 0; s < sides; s++) { const t = s / sides * 2 * Math.PI, cs = Math.cos(t), sn = Math.sin(t); b.vertex(x + cs * p[i][0], y + p[i][1], z + sn * p[i][0], cs * dy / l, -dr / l, sn * dy / l, k); }
    if (last >= 0) for (let s = 0; s < sides; s++) { const n = (s + 1) % sides; b.idx.push(last + s, at + n, last + n, last + s, at + s, at + n); }
    last = at;
  }
}
const hex = (c: string) => parseInt(c.slice(1), 16), cells = COLS * ROWS;
/** Where the front of a thing is on its sheet: rows are counted from above there, uv goes up. */
const packAt = (i: number): { m: Look; uv: [number, number, number, number] } => { const k = i % cells, c = k % COLS, r = Math.floor(k / COLS), e = 0.0015; return { m: pictured(i < cells ? SHEETS.packs : SHEETS.packs2, 0, LIST[i].form === "bag" ? 0.22 : 0.36), uv: [c / COLS + e, 1 - (r + 1) / ROWS + e, (c + 1) / COLS - e, 1 - r / ROWS - e] }; };
/** A bottle or a can of drink `i`, its label round the front. */
const bottle = (b: Builder, x: number, y: number, z: number, d: Dice, i = d.int(24), s = 1, turn = 1) => {
  const q = DRINKS[i], can = !q.clear, strong = i >= 24, wine = i >= 24 && i < 26, r = (can ? 0.033 : strong ? 0.038 : 0.032) * s, h = (can ? 0.122 : strong ? (wine ? 0.3 : 0.27) : 0.21 + i % 3 * 0.006) * s, glass = paint(hex(q.body), 0.12), cap = paint(hex(q.cap), 0.35);
  if (can) lathe(b, x, y, z, [[r * 0.8, 0], [r, 0.006], [r, h - 0.01], [r * 0.82, h], [0, h]], k => k > 1 ? STEEL : paint(hex(q.body), 0.25), 10);
  else if (strong) lathe(b, x, y, z, [[r * 0.94, 0], [r, 0.008], [r, h * 0.6], [r * (wine ? 0.8 : 0.9), h * 0.68], [r * 0.4, h * 0.78], [r * 0.36, h * 0.9], [r * 0.4, h * 0.9], [r * 0.4, h], [0, h]], k => k > 4 ? cap : glass, 10);
  else lathe(b, x, y, z, [[r * 0.88, 0], [r, 0.01], [r, h * 0.3], [r * 0.95, h * 0.33], [r, h * 0.36], [r, h * 0.66], [r * 0.42, h * 0.86], [r * 0.4, h * 0.92], [r * 0.46, h * 0.92], [r * 0.46, h], [0, h]], k => k > 6 ? cap : glass, 10);
  const c = i % 8, w = Math.floor(i / 8), lo = y + h * (can ? 0.08 : strong ? 0.12 : 0.34), hi = y + h * (can ? 0.92 : strong ? 0.56 : 0.68), R = r * 1.07, N = 5, half = can ? 1.45 : 1.25, m = pictured(SHEETS.bottles, 0, can ? 0.25 : 0.4), at = (k: number): [number, number] => { const a = (k / N * 2 - 1) * half; return [x + turn * R * Math.sin(a), z + turn * R * Math.cos(a)]; };
  for (let k = 0; k < N; k++) { const [x0, z0] = at(k), [x1, z1] = at(k + 1); b.quad([x0, lo, z0], [x1, lo, z1], [x1, hi, z1], [x0, hi, z0], m, m.cavity, [(c + k / N) / 8 + 0.001, 1 - (w + 1) / 4 + 0.002, (c + (k + 1) / N) / 8 - 0.001, 1 - w / 4 - 0.002]); }
};
/** Wide and high in metres, by kind. */
const SIZE: Record<Kind, [number, number]> = { chips: [0.17, 0.23], noodles: [0.13, 0.17], carton: [0.075, 0.2], drug: [0.09, 0.12], wash: [0.13, 0.22], sweets: [0.12, 0.16], tissue: [0.12, 0.16], sauce: [0.08, 0.2], tea: [0.12, 0.17], rice: [0.16, 0.22] };
/** One row of goods on a shelf: from x0 to x1, no higher than h, standing back from z. One kind of thing, some of each sort beside each other. */
function goods(b: Builder, x0: number, x1: number, y: number, z: number, h: number, deep: number, d: Dice, flip = false, only?: Kind | "drink") {
  const kind = only ?? d.weigh([[3, "chips"], [2.4, "noodles"], [2.4, "sweets"], [1.8, "drug"], [2, "wash"], [1.6, "sauce"], [1.6, "tea"], [1, "carton"], [1, "tissue"], [0.8, "rice"], [2.4, "drink"]] as const), turn = flip ? -1 : 1; let x = x0 + 0.01;
  if (kind === "drink") { while (x < x1 - 0.07) { const i = d.int(24), n = 2 + d.int(4); for (let k = 0; k < n && x < x1 - 0.07; k++) { if (d.chance(0.95)) bottle(b, x + 0.036, y, z - turn * (0.04 + d.range(0, 0.012)), d, i, Math.min(1, h / 0.215), turn); x += 0.073; } } return; }
  const all = ofKind(kind), [W, H] = SIZE[kind], s = Math.min(1.1, (h - 0.015) / H, d.range(0.9, 1.1)); let at = d.int(all.length);
  while (x < x1 - 0.06) {
    const i = all[at++ % all.length], p = LIST[i], n = 1 + d.int(kind === "chips" || kind === "rice" ? 3 : 4), w = W * s, t = H * s * d.range(0.94, 1), { m, uv } = packAt(i), side = paint(hex(p.ground), 0.4), low = paint(hex(p.deep), 0.4), from = x, dd = Math.min(deep, kind === "drug" || kind === "sweets" ? 0.16 : 0.24), there = Array.from({ length: n }, () => !d.chance(0.07));
    for (let k = 0; k < n && x + w < x1 + 0.004; k++, x += w + 0.003) {
      if (!there[k]) continue; const back = d.chance(0.14) ? d.range(0.03, 0.1) : d.range(0, 0.01), z1 = z - turn * back, lean = d.range(-0.006, 0.006);
      if (p.form === "bag" || p.form === "bottle") {
        // A pillow, or a pouch that stands: thick in the middle, sealed at its ends.
        const bulge = Math.min(0.045, w * 0.24), foot = p.form === "bottle" ? 0.8 : 0.12, C = 4, R = 5, P = (u: number, v: number, front: boolean): V3 => { const e = (1 - (2 * u - 1) ** 4) * (v < 0.5 ? foot + (1 - foot) * Math.sin(Math.min(1, v / 0.35) * Math.PI / 2) : Math.sin(Math.min(1, (1 - v) / 0.35) * Math.PI / 2)), crease = 0.003 * Math.sin(u * 17 + k * 2 + v * 5) * (1 - Math.abs(2 * v - 1)); return [x + (flip ? 1 - u : u) * w + (v - 0.5) * lean * 2, y + v * t, z1 - turn * (bulge + 0.004 - (front ? 1 : -1) * (e * bulge + crease))]; };
        for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { const u0 = c / C, u1 = (c + 1) / C, v0 = r / R, v1 = (r + 1) / R; b.quad(P(u0, v0, true), P(u1, v0, true), P(u1, v1, true), P(u0, v1, true), m, m.cavity, [uv[0] + (uv[2] - uv[0]) * u0, uv[1] + (uv[3] - uv[1]) * v0, uv[0] + (uv[2] - uv[0]) * u1, uv[1] + (uv[3] - uv[1]) * v1]); if (c === 0 || c === C - 1 || r === R - 1) b.quad(P(u1, v0, false), P(u0, v0, false), P(u0, v1, false), P(u1, v1, false), low); }
        // The next one behind it.
        const z2 = z1 - turn * (bulge * 2 + 0.012); b.quad(...(flip ? [[x + w, y, z2], [x, y, z2], [x, y + t * 0.97, z2], [x + w, y + t * 0.97, z2]] : [[x, y, z2], [x + w, y, z2], [x + w, y + t * 0.97, z2], [x, y + t * 0.97, z2]]) as [V3, V3, V3, V3], m, m.cavity, uv);
      } else {
        // A box, others of its kind behind it, and their sides printed as well. Who took the first of them left a gap; who put one back did not set it straight.
        const thick = kind === "drug" || kind === "sweets" ? 0.042 : Math.min(0.085, w * 0.62), m2 = Math.max(1, Math.floor(dd / thick)), turned = (flip ? Math.PI : 0) + (d.chance(0.1) ? d.range(-0.22, 0.22) : d.range(-0.025, 0.025)), cs = Math.cos(turned), sn = Math.sin(turned), cx = x + w / 2, e = w / 2 - 0.0015, Q = (u: number, v: number, q: number): V3 => [cx + u * cs - q * sn, y + v, z1 - u * sn - q * cs], deepest = m2 * thick;
        b.quad(Q(-e, 0, 0), Q(e, 0, 0), Q(e, t, 0), Q(-e, t, 0), m, m.cavity, uv); b.quad(Q(-e, t, 0), Q(e, t, 0), Q(e, t, deepest), Q(-e, t, deepest), side);
        for (let i = 0; i < m2; i++) { const q0 = i * thick + (i ? 0.0015 : 0), q1 = (i + 1) * thick, s = t * (i && d.chance(0.15) ? 0.93 : 1), edge: [number, number, number, number] = [uv[0], uv[1], uv[0] + (uv[2] - uv[0]) * Math.min(1, thick / w), uv[3]]; if (!there[k + 1] || x + w * 2 > x1) b.quad(Q(e, 0, q0), Q(e, 0, q1), Q(e, s, q1), Q(e, s, q0), m, m.cavity, edge); if (k === 0 || !there[k - 1]) b.quad(Q(-e, 0, q1), Q(-e, 0, q0), Q(-e, s, q0), Q(-e, s, q1), m, m.cavity, edge); }
        if (kind === "drug" && t * 1.6 < h && d.chance(0.3)) box(b, x + 0.004, x + w - 0.006, y + t, y + t + 0.03, Math.min(z1 - turn * 0.01, z1 - turn * dd), Math.max(z1 - turn * 0.01, z1 - turn * dd), side, 0.001, "d");
      }
    }
    if (x === from) break;
  }
}
/** A card with a price: one for the edge of a shelf, or a large one that shouts. */
const priced = (d: Dice, loud = false): [number, number, number, number] => { const i = d.int(4), j = d.int(4) + (loud ? 4 : 0), e = 0.0015; return [i / 4 + e, j / 8 + e, (i + 1) / 4 - e, (j + 1) / 8 - e]; };
// Bespoke shelving uses the same products and printed price cards as the kit.
export { packAt, priced };
/** The strip of prices along a shelf's edge. */
const tags = (b: Builder, x0: number, x1: number, y: number, z: number, d: Dice, flip = false) => { box(b, x0, x1, y - 0.035, y, Math.min(z, z + (flip ? -0.006 : 0.006)), Math.max(z, z + (flip ? -0.006 : 0.006)), WHITE, 0, flip ? "f" : "b"); const m = pictured(SHEETS.prices, 0, 0.5); for (let x = x0 + 0.04; x < x1 - 0.07; x += d.range(0.09, 0.2)) front(b, x, x + 0.058, y - 0.032, y - 0.003, flip ? z - 0.008 : z + 0.008, m, priced(d), flip); };
/** Cards stuck to the edge of a shelf, and none of them straight. */
const shouts = (b: Builder, x0: number, x1: number, y: number, z: number, n: number, d: Dice) => { const m = pictured(SHEETS.prices, 0, 0.7); for (let i = 0; i < n; i++) { const w = d.range(0.13, 0.21) / 2, h = w * 0.5, x = d.range(x0 + w, x1 - w), a = d.range(-0.09, 0.09), c = Math.cos(a), s = Math.sin(a), v = y + d.range(-0.5, 0.5) * h, lean = d.range(0.004, 0.02), P = (p: number, q: number): V3 => [x + p * c - q * s, v + p * s + q * c, z + 0.004 + i * 0.0012 + (h - q) * lean / h]; b.quad(P(-w, -h), P(w, -h), P(w, h), P(-w, h), m, m.cavity, priced(d, true)); } };
const made = (seed: number, f: (b: Builder, d: Dice) => void): Piece => ({ mesh: (): MeshData => { const b = new Builder(0, 0); f(b, new Dice(seed, 31)); return b.mesh(); }, uv: true });

/** Shelving 1.2 m long that is reached from both sides. */
const gondola = (seed: number) => made(seed, (b, d) => {
  box(b, -0.6, 0.6, 0, 0.12, -0.42, 0.42, DARK, 0, "d"); box(b, -0.6, 0.6, 0.12, 1.5, -0.012, 0.012, WHITE, 0, "d"); for (const x of [-0.6, 0.585]) box(b, x, x + 0.015, 0.12, 1.5, -0.03, 0.03, STEEL);
  for (const [k, y] of [0.12, 0.42, 0.7, 0.96, 1.22].entries()) { const w = k ? 0.34 - k * 0.02 : 0.42; box(b, -0.595, 0.595, y - 0.02, y, -w, w, WHITE); for (const flip of [false, true]) { const z = flip ? -w : w; tags(b, -0.595, 0.595, y + 0.008, z, d, flip); goods(b, -0.58, 0.58, y, z * 0.95, k === 4 ? 0.26 : 0.25, 0.25, d, flip); } }
});
/** What a shop wheels out before its window in the morning: shelves that step back, z = 0 is the wall behind it. */
const stand = (seed: number) => made(seed, (b, d) => {
  const board = paint(d.pick([0xf2d21c, 0xd83a2c, 0xe9e6dc, 0x2f7fc4]), 0.5), shelf = d.pick([WHITE, STEEL, WOOD]); for (const x of [-0.6, 0.6]) { for (const z of [0.03, 0.5]) box(b, x - 0.011, x + 0.011, 0.02, z < 0.1 ? 1.44 : 0.22, z - 0.011, z + 0.011, STEEL, 0.003); for (let k = 0; k < 7; k++) { const y = 0.16 + k * 0.2, z = 0.5 - Math.max(0, y - 0.16) * 0.33; box(b, x - 0.004, x + 0.004, y - 0.004, y + 0.004, 0.03, z, STEEL); } }
  for (let k = 0; k < 4; k++) { const y = 0.17 + k * 0.31, z = 0.52 - k * 0.1; box(b, -0.595, 0.595, y - 0.018, y, z - 0.34, z, shelf, 0.002); tags(b, -0.59, 0.59, y + 0.01, z, d); goods(b, -0.58, 0.58, y, z - 0.012, 0.27, 0.27, d); shouts(b, -0.56, 0.56, y - 0.02, z + 0.012, 1 + d.int(3), d); }
  box(b, -0.6, 0.6, 1.46, 1.7, 0.02, 0.05, board, 0.004); shouts(b, -0.3, 0.3, 1.58, 0.054, 1, d); for (const [x, n] of [[-0.42, 0], [0.42, 1]]) { const m = pictured(SHEETS.prices, 0, 0.6); front(b, x - 0.17, x + 0.17, 1.495, 1.665, 0.0525 + n * 0.0002, m, priced(d, true)); }
  for (const x of [-0.56, 0.56]) for (const z of [0.06, 0.46]) box(b, x - 0.012, x + 0.012, 0, 0.05, z - 0.025, z + 0.025, DARK, 0.004);
});
/** A cage on wheels, waist high, with what has to go today. */
const wagon = (seed: number) => made(seed, (b, d) => {
  const X = 0.52, Z = 0.29, top = 0.78, rod = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => box(b, x0 - 0.0025, x1 + 0.0025, y0 - 0.0025, y1 + 0.0025, z0 - 0.0025, z1 + 0.0025, STEEL); box(b, -X, X, 0.5, 0.52, -Z, Z, WHITE, 0.002); box(b, -X, X, 0.13, 0.145, -Z, Z, STEEL, 0.002);
  for (const x of [-X, X]) for (const z of [-Z, Z]) { box(b, x - 0.012, x + 0.012, 0.06, top, z - 0.012, z + 0.012, STEEL, 0.003); lathe(b, x, 0, z, [[0.012, 0], [0.03, 0.012], [0.03, 0.05], [0.012, 0.06], [0, 0.06]], DARK, 8); }
  for (const y of [0.55, 0.62, 0.69, top]) { for (const z of [-Z, Z]) rod(-X, X, y, y, z, z); for (const x of [-X, X]) rod(x, x, y, y, -Z, Z); } for (let x = -X + 0.065; x < X; x += 0.065) for (const z of [-Z, Z]) rod(x, x, 0.52, top, z, z); for (let z = -Z + 0.065; z < Z; z += 0.065) for (const x of [-X, X]) rod(x, x, 0.52, top, z, z);
  for (let r = 0; r < 3; r++) goods(b, -X + 0.01, X - 0.01, 0.52 + r * 0.035, Z - 0.03 - r * 0.18, 0.27, 0.13, d); for (let i = 0; i < 3; i++) { const x = -0.33 + i * 0.33, h = d.range(0.2, 0.3); box(b, x - 0.15, x + 0.15, 0.145, 0.145 + h, -0.24, 0.24, KRAFT, 0.004, "d"); box(b, x - 0.025, x + 0.025, 0.145 + h, 0.146 + h, -0.24, 0.24, paint(0xc8b48a, 0.3)); }
  shouts(b, -X, X, 0.66, Z + 0.006, 2 + d.int(2), d); box(b, 0.3, 0.312, top, 1.2, -Z, -Z + 0.012, STEEL); front(b, 0.12, 0.49, 1.02, 1.205, -Z + 0.014, pictured(SHEETS.prices, 0, 0.7), priced(d, true));
});
const wall = (seed: number, sheet?: "spines" | "covers" | "liquor") => made(seed, (b, d) => {
  const wood = sheet && sheet !== "covers", M = wood ? WALNUT : WHITE, H = sheet === "covers" ? 1.35 : 2.1, D = sheet === "spines" ? 0.24 : 0.42;
  box(b, -0.6, 0.6, 0, H, -0.02, 0, M, 0, "b"); if (sheet === "covers") {
    // Its sides slope with the rows of magazines, and carry what the publisher sent.
    const L: [number, number][] = [[0, 0], [0.42, 0], [0.42, 0.4], [0.14, H], [0, H]], side = (x: number, out: number) => { const q = (z: number, y: number): V3 => [x, y, z], f = (i: V3, j: V3, k: V3, l: V3, m: Look, uv?: [number, number, number, number]) => out > 0 ? b.quad(j, i, l, k, m, m.cavity, uv && [uv[2], uv[1], uv[0], uv[3]]) : b.quad(i, j, k, l, m, m.cavity, uv); f(q(0, 0), q(0.42, 0), q(0.42, 0.4), q(0, 0.4), M); f(q(0, 0.4), q(0.42, 0.4), q(0.14, H), q(0, H), M); };
    for (const e of [-1, 1]) { side(e * 0.6, e); side(e * 0.582, -e); for (let i = 1; i < 4; i++) { const [z0, y0] = L[i], [z1, y1] = L[i + 1], X = [e * 0.6, e * 0.582].sort((p, q) => p - q); b.quad([X[0], y0, z0], [X[1], y0, z0], [X[1], y1, z1], [X[0], y1, z1], M); }
      for (const [z0, y0, w, h] of [[0.045, 0.5, 0.21, 0.297], [0.07, 0.14, 0.297, 0.21]] as const) { const uv = cellOf(d.chance(0.5) ? "notices" : "covers", d), k = d.chance(0.5) ? SHEETS.notices : SHEETS.covers, X = e * 0.6015, q: V3[] = e > 0 ? [[X, y0, z0 + w], [X, y0, z0], [X, y0 + h, z0], [X, y0 + h, z0 + w]] : [[X, y0, z0], [X, y0, z0 + w], [X, y0 + h, z0 + w], [X, y0 + h, z0]]; b.quad(q[0], q[1], q[2], q[3], pictured(k, 0, 0.45), k, uv); } }
  } else for (const x of [-0.6, 0.58]) box(b, x, x + 0.02, 0, H, 0, D, M, 0.002, "b"); if (wood) box(b, -0.6, 0.6, H, H + 0.03, -0.02, D + 0.01, M, 0.003, "b");
  if (sheet === "covers") { for (let r = 0; r < 4; r++) for (let i = 0; i < 6; i++) { const x = -0.57 + i * 0.19, y = 0.2 + r * 0.29, z = 0.38 - r * 0.09, uv = cellOf("covers", d); if (d.chance(0.06)) continue; b.quad([x, y, z], [x + 0.18, y, z], [x + 0.18, y + 0.25, z - 0.06], [x, y + 0.25, z - 0.06], pictured(SHEETS.covers, 0, 0.25), SHEETS.covers, uv); box(b, x, x + 0.18, y - 0.03, y, z - 0.03, z + 0.02, STEEL); } box(b, -0.58, 0.58, 0, 0.18, 0, 0.4, WHITE, 0.004, "bd"); return; }
  const n = sheet === "spines" ? 6 : sheet ? 5 : 6;
  for (let k = 0; k < n; k++) {
    const y = 0.1 + k * (H - 0.12) / n, h = (H - 0.12) / n; box(b, -0.58, 0.58, y - 0.022, y, 0, D - 0.01, M, 0, "b");
    if (sheet === "spines") { const j = d.int(6), u = d.range(0, 0.28), w = 0.7; for (let i = 0; i < 4; i++) { const a = -0.57 + i * 0.285, t = d.range(0.2, 0.235), z = D - d.range(0.04, 0.07); front(b, a, a + 0.28, y, y + t, z, pictured(SHEETS.spines), [u + w * i / 4, 1 - (j + 1) / 6 + 0.003, u + w * (i + 0.98) / 4, 1 - (j + 1) / 6 + 0.003 + 0.158 * t / 0.235]); box(b, a, a + 0.28, y, y + t, 0.03, z - 0.001, paint(0xe8e2d2, 0.9), 0, "fbd"); } }
    else if (sheet === "liquor") { for (let x = -0.54; x < 0.55; x += 0.085) if (d.chance(0.93)) bottle(b, x, y, D - 0.1, d, 24 + d.int(8), d.range(1, 1.12)); }
    else { tags(b, -0.58, 0.58, y + 0.008, D - 0.01, d); goods(b, -0.57, 0.57, y, D - 0.03, h - 0.03, 0.3, d); }
  }
});
/** Open fridge, lit from within. */
const fridge = made(5, (b, d) => {
  box(b, -0.45, 0.45, 0, 0.35, 0, 0.72, WHITE, 0.006, "bd"); box(b, -0.45, 0.45, 1.86, 2.05, 0, 0.62, WHITE, 0.006, "b"); for (const x of [-0.45, 0.42]) box(b, x, x + 0.03, 0.35, 1.86, 0, 0.62, WHITE, 0, "bdt"); box(b, -0.42, 0.42, 0.35, 1.86, 0.03, 0.05, paint(0xf4f6f6, 0.4), 0, "bdt");
  b.quad([-0.42, 1.855, 0.05], [0.42, 1.855, 0.05], [0.42, 1.855, 0.6], [-0.42, 1.855, 0.6], WHITE); box(b, -0.4, 0.4, 1.83, 1.85, 0.54, 0.58, lamp(0xf4f8ff, 0.75)); front(b, -0.44, 0.44, 1.89, 2.02, 0.623, pictured(d.int(12) * 3 + 1, 0.4), [0, 0.8, 1, 0.95]);
  for (let k = 0; k < 5; k++) { const y = 0.37 + k * 0.29, D = 0.6 - k * 0.05; box(b, -0.42, 0.42, y - 0.012, y, 0.05, D, STEEL, 0, "b"); if (k) { box(b, -0.4, 0.4, y - 0.03, y - 0.014, D - 0.03, D - 0.012, lamp(0xf4f8ff, 0.5)); } tags(b, -0.42, 0.42, y + 0.01, D, d); if (k < 4) for (let x = -0.38, i = 0; x < 0.4;) { i = k === 2 ? 16 + d.int(8) : d.int(16); for (let n = 1 + d.int(3); n > 0 && x < 0.4; n--, x += 0.074) bottle(b, x, y, D - 0.05, d, i); } else goods(b, -0.41, 0.41, y, D - 0.02, 0.22, 0.2, d, false, "carton"); }
});
const counter = made(7, (b, d) => {
  box(b, -0.8, 0.8, 0, 0.92, -0.3, 0.26, paint(0xd9d4c8, 0.5), 0.004, "d"); box(b, -0.82, 0.82, 0.92, 0.96, -0.33, 0.32, WHITE, 0.005); box(b, -0.8, 0.8, 0.02, 0.5, 0.262, 0.27, paint(0xc8482e, 0.4), 0, "b"); front(b, -0.5, 0.5, 0.3, 0.86, 0.272, pictured(d.int(POSTERS)), [0, 0.22, 1, 0.78]);
  box(b, 0.2, 0.58, 0.96, 1.06, -0.2, 0.16, DARK, 0.008, "d"); box(b, 0.26, 0.52, 1.1, 1.32, -0.1, -0.06, DARK, 0.004); b.quad([0.28, 1.12, -0.058], [0.5, 1.12, -0.058], [0.5, 1.3, -0.058], [0.28, 1.3, -0.058], lamp(0x9fc4e8, 0.4)); box(b, 0.37, 0.41, 1.06, 1.12, -0.09, -0.07, DARK);
  goods(b, -0.75, 0.1, 0.96, 0.2, 0.16, 0.12, d, false, "sweets"); box(b, 0.62, 0.78, 0.96, 1.14, -0.1, 0.12, paint(0x1d63ad, 0.4), 0.01, "d");
});
const bar = made(9, (b, d) => {
  box(b, -0.75, 0.75, 0, 0.98, -0.28, 0.1, WALNUT, 0.004, "d"); box(b, -0.75, 0.75, 0.98, 1.03, -0.34, 0.24, WOOD, 0.008); for (let x = -0.7; x < 0.75; x += 0.1) box(b, x, x + 0.012, 0.05, 0.95, 0.1, 0.106, DARK, 0, "b"); box(b, -0.75, 0.75, 0.18, 0.22, 0.2, 0.24, STEEL, 0.008); box(b, -0.75, 0.75, 1.03, 1.24, -0.34, -0.22, WALNUT, 0.004, "d");
  for (let i = 0; i < 2; i++) { const x = -0.38 + i * 0.75; lathe(b, x - 0.12, 1.03, 0.08, [[0.03, 0], [0.065, 0.02], [0.07, 0.025], [0.05, 0.02], [0, 0.015]], paint(d.pick([0xe9e6dc, 0x2f3b4a, 0x7a4a34]), 0.25), 14); lathe(b, x + 0.1, 1.03, 0.06, [[0.03, 0], [0.036, 0.11], [0.033, 0.11], [0.028, 0.01], [0, 0.01]], paint(0xe2a72a, 0.1), 10); box(b, x - 0.02, x + 0.16, 1.03, 1.038, 0.17, 0.176, WOOD); bottle(b, x + 0.25, 1.03, -0.05, d, 24 + d.int(8), 0.8); }
  front(b, -0.7, 0.7, 1.26, 1.5, -0.33, pictured(SHEETS.menus), cellOf("menus", d, 12)); 
});
const chairAt = (b: Builder, x: number, z: number, s: number, seat: Look) => { box(b, x - 0.2, x + 0.2, 0.42, 0.46, z - 0.2, z + 0.2, seat, 0.012); for (const i of [-1, 1]) for (const j of [-1, 1]) box(b, x + i * 0.17 - 0.014, x + i * 0.17 + 0.014, 0, j === s ? 0.86 : 0.42, z + j * 0.17 - 0.014, z + j * 0.17 + 0.014, WALNUT, 0.003, "d"); box(b, x - 0.19, x + 0.19, 0.62, 0.86, z + s * 0.17 - 0.01, z + s * 0.17 + 0.01, seat, 0.006); };
const table = made(11, (b, d) => {
  box(b, -0.35, 0.35, 0.7, 0.735, -0.35, 0.35, WOOD, 0.006); lathe(b, 0, 0, 0, [[0.22, 0], [0.22, 0.015], [0.03, 0.04], [0.03, 0.7]], DARK, 12); chairAt(b, 0, 0.55, 1, look(0x7a3328, layer.plaster, 0.7)); chairAt(b, 0, -0.55, -1, look(0x7a3328, layer.plaster, 0.7));
  bottle(b, -0.26, 0.735, 0, d, 29, 0.5); bottle(b, -0.19, 0.735, 0.02, d, 31, 0.42); box(b, -0.3, -0.1, 0.735, 0.9, -0.14, -0.12, WALNUT, 0.002); front(b, -0.29, -0.11, 0.745, 0.895, -0.118, pictured(SHEETS.menus), cellOf("menus", d, 3)); for (const z of [-0.18, 0.18]) lathe(b, 0.08, 0.735, z, [[0.04, 0], [0.08, 0.03], [0.085, 0.032], [0.04, 0.008], [0, 0.008]], paint(0xe9e6dc, 0.2), 14);
});
const stool = made(12, b => { lathe(b, 0, 0, 0, [[0.2, 0], [0.2, 0.012], [0.025, 0.035], [0.025, 0.64], [0.16, 0.65], [0.175, 0.67], [0.175, 0.71], [0.16, 0.73], [0, 0.735]], k => k > 3 ? look(0x6b2c22, layer.plaster, 0.6) : STEEL, 16); });
/** A tube through rows of points, each a ring round what is inside: with the normals that its own form gives it. */
function hose(b: Builder, rows: V3[][], of: (row: number, k: number) => Look) {
  const K = rows[0].length, at = b.pos.length / 3, mean = rows.map(r => r.reduce((s, p) => [s[0] + p[0] / K, s[1] + p[1] / K, s[2] + p[2] / K], [0, 0, 0])); let turn = 0;
  const N = rows.map((r, i) => r.map((p, k) => { const u = r[(k + 1) % K], v = r[(k + K - 1) % K], f = rows[Math.min(rows.length - 1, i + 1)][k], g = rows[Math.max(0, i - 1)][k], a = [u[0] - v[0], u[1] - v[1], u[2] - v[2]], c = [f[0] - g[0], f[1] - g[1], f[2] - g[2]], n = [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]], l = Math.hypot(...n) || 1; turn += (n[0] * (p[0] - mean[i][0]) + n[2] * (p[2] - mean[i][2])) / l; return n.map(e => e / l); })), way = turn < 0 ? -1 : 1;
  rows.forEach((r, i) => r.forEach((p, k) => b.vertex(p[0], p[1], p[2], N[i][k][0] * way, N[i][k][1] * way, N[i][k][2] * way, of(i, k))));
  for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < K; k++) { const q = (k + 1) % K, [a, c, e, g] = [at + i * K + k, at + i * K + q, at + (i + 1) * K + q, at + (i + 1) * K + k]; if (way > 0) b.idx.push(a, c, e, a, e, g); else b.idx.push(a, e, c, a, g, e); }
}
/** Clothes on hangers: runs of the same shirt or coat, each as thick as cloth hangs, with sleeves, folds that open towards the hem, and shade
 *  between them. */
const rack = (seed: number) => made(seed, (b, d) => {
  for (const x of [-0.6, 0.6]) { box(b, x - 0.013, x + 0.013, 0, 1.5, -0.013, 0.013, STEEL, 0.003); box(b, x - 0.013, x + 0.013, 0, 0.03, -0.25, 0.25, STEEL, 0.004); } box(b, -0.6, 0.6, 1.47, 1.5, -0.014, 0.014, STEEL, 0.003);
  const tones = d.pick([[0x24334d, 0x1c1c1d, 0x77797c, 0xbfbbb0, 0x39424c], [0xc2ae8c, 0x6f5338, 0x4b3a2c, 0xd2ccbf, 0x3b3a34], [0x7e2f29, 0x2f3a33, 0xbdb8ab, 0x1c1c1d, 0x4d5a68], [0x8a9883, 0xc9bfab, 0x5f7488, 0xa9857c, 0x2a2c30]]);
  let left = 0, hue = 0, long = 1, sleeve = 1, stripe = 0, w0 = 0.22, thick = 0.03;
  for (let x = -0.55; x < 0.56;) {
    if (left-- <= 0) { left = 1 + d.int(5); hue = d.pick(tones); long = d.weigh([[5, 0.66], [2, 0.8], [2, 1.02]] as const); sleeve = d.weigh([[3, 0.5], [2, 0.2], [0.6, 0]] as const); stripe = d.chance(0.07) ? 2 + d.int(2) : 0; w0 = d.range(0.2, 0.235); thick = d.range(0.018, 0.034) * (long > 0.9 ? 1.25 : 1); }
    const h = long * d.range(0.97, 1.03), t = thick * d.range(0.85, 1.15), f = d.range(16, 30), q = d.range(0, 6), lean = d.range(-0.05, 0.05), turn = d.range(-0.09, 0.09), R = 13, K = 26, shade = d.range(0.86, 1.06), m = look(hue, layer.plaster, 0.92), pale = look(0xd8d4c8, layer.plaster, 0.92), of = (deep: number, on = false): Look => { const c = on ? pale : m; return { ...c, tint: c.tint.map(v => Math.min(255, v * shade)) as Look["tint"], cavity: Math.round(255 * deep) }; };
    const P = (u: number, y: number, z: number): V3 => [x + u + z * turn + (1.42 - y) * lean, y, z];
    hose(b, Array.from({ length: R + 1 }, (_, i) => { const v = i / R, y = 1.425 - 0.012 * (1 - v) - h * v, w = v < 0.14 ? 0.045 + (w0 - 0.045) * Math.sqrt(v / 0.14) : w0 * (1 + 0.1 * (v - 0.14) * (long > 0.75 ? 1.8 : 0.6)), drop = v < 0.14 ? 0 : 1; return Array.from({ length: K }, (_, k) => { const a = k / K * 6.28319, c = Math.cos(a), s = Math.sin(a), z = w * Math.sign(c) * Math.abs(c) ** 0.8, fold = Math.sin(z * f + q + v * 1.3) * 0.011 * v * drop, e = t * (0.55 + 0.45 * Math.min(1, v / 0.2) + 0.25 * v) * Math.sign(s) * Math.abs(s) ** 0.7; return P(e + fold, y - (v < 0.14 ? 0 : 0.012 * v * Math.sin(z * 9 + q)), z); }); }), (i, k) => of(0.18 + 0.5 * Math.abs(Math.sin(k / K * 6.28319)) ** 1.5, stripe > 0 && i > 1 && i % stripe === 0));
    // Its sleeves hang down in front of the seam, a little to the fore.
    if (sleeve) for (const e of [1, -1]) { const S = 9, C = 10, l = sleeve * d.range(0.95, 1.04), side = d.range(-0.006, 0.006), way = d.range(0.0, 0.05); hose(b, Array.from({ length: S + 1 }, (_, i) => { const v = i / S, y = 1.352 - l * v, r = (0.056 - 0.02 * v) * (i ? 1 : 0.75), z0 = e * (w0 * 0.9 + 0.012 + way * v); return Array.from({ length: C }, (_, k) => { const a = k / C * 6.28319, crease = 1 + 0.16 * Math.sin(v * 21 + q + a * 2); return P(side + t * 0.92 * Math.sin(a) * crease * 0.8, y, z0 + r * Math.cos(a) * 0.72); }); }), (_, k) => of(0.1 + 0.45 * Math.abs(Math.sin(k / C * 6.28319)))); }
    { const [a, c] = [P(-0.0018, 1.42, 0), P(0.0018, 1.5, 0)]; box(b, Math.min(a[0], c[0]) - 0.001, Math.max(a[0], c[0]) + 0.001, 1.42, 1.505, -0.002, 0.002, STEEL); }
    if (d.chance(0.45)) { const y = 1.25 - d.range(0, 0.25), z = w0 * 0.98 + 0.04; const c = P(0.004, y, z); { const X = c[0], Z = z + 0.012; b.quad([X - 0.018, y - 0.055, Z], [X + 0.018, y - 0.055, Z], [X + 0.018, y, Z], [X - 0.018, y, Z], paint(0xeceae2, 0.6)); } }
    x += t * 1.7 + d.range(0.008, 0.022);
  }
});
const folded = made(15, (b, d) => { box(b, -0.7, 0.7, 0.68, 0.72, -0.4, 0.4, WOOD, 0.005); for (const x of [-0.64, 0.6]) for (const z of [-0.35, 0.31]) box(b, x, x + 0.04, 0, 0.68, z, z + 0.04, DARK, 0.003, "d"); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const m = d.pick([0x24334d, 0xd8d4c8, 0x9c3b34, 0x7d94a8, 0xc9b28a, 0x3b4a3d]), x = -0.52 + i * 0.35, z = -0.19 + j * 0.38; for (let k = 0; k < 2 + d.int(5); k++) { const y = 0.72 + k * 0.032, a = d.range(-0.008, 0.008); box(b, x - 0.13 + a, x + 0.13 + a, y, y + 0.031, z - 0.15, z + 0.15, look(m, layer.plaster, 0.9), 0.011); } } });
const desk = made(17, (b, d) => { box(b, -0.7, 0.7, 0.7, 0.73, -0.35, 0.35, WHITE, 0.003); for (const x of [-0.68, 0.64]) box(b, x, x + 0.04, 0, 0.7, -0.33, 0.33, STEEL, 0.003, "d"); box(b, -0.3, 0.3, 0.84, 1.2, -0.2, -0.17, DARK, 0.005); b.quad([-0.285, 0.855, -0.168], [0.285, 0.855, -0.168], [0.285, 1.185, -0.168], [-0.285, 1.185, -0.168], lamp(0xb9d2ea, 0.35)); box(b, -0.03, 0.03, 0.73, 0.9, -0.24, -0.2, DARK); box(b, -0.22, 0.22, 0.73, 0.745, 0.02, 0.16, DARK, 0.003); for (let i = 0; i < 3; i++) box(b, 0.38, 0.62, 0.73 + i * 0.05, 0.775 + i * 0.05, -0.2, 0.12, paint(d.pick(HUES), 0.6), 0.002); chairAt(b, 0, 0.62, 1, DARK); });
const sofa = made(18, b => { const m = tinted(layer.plaster, 0.8); box(b, -0.75, 0.75, 0.1, 0.42, -0.3, 0.35, m, 0.04, "d"); box(b, -0.75, 0.75, 0.42, 0.8, -0.35, -0.16, m, 0.05, "d"); for (const x of [-0.7, 0.66]) box(b, x, x + 0.04, 0, 0.1, -0.25, 0.3, DARK); });
/** Lamps in the ceiling: y = 0 is the ceiling. */
const panel = made(19, b => { box(b, -0.62, 0.62, -0.035, 0, -0.17, 0.17, WHITE, 0.006, "t"); b.quad([-0.58, -0.036, -0.13], [0.58, -0.036, -0.13], [0.58, -0.036, 0.13], [-0.58, -0.036, 0.13], lamp(0xf3f6ff, 0.95)); });
const pendant = made(20, b => { lathe(b, 0, -0.95, 0, [[0.17, 0], [0.16, 0.08], [0.06, 0.17], [0.012, 0.19], [0.006, 0.2], [0.006, 0.95]], tinted(layer.paint, 0.4), 18); lathe(b, 0, -0.95, 0, [[0.155, 0.004], [0.145, 0.075], [0.05, 0.16]].reverse() as [number, number][], paint(0xf0e6d0, 0.6), 18); lathe(b, 0, -0.93, 0, [[0.01, 0], [0.045, 0.02], [0.05, 0.05], [0.02, 0.1]], lamp(0xffd08a, 1), 10); });
const spots = made(21, b => { box(b, -0.6, 0.6, -0.035, 0, -0.018, 0.018, DARK, 0.003, "t"); for (const x of [-0.45, 0, 0.45]) { lathe(b, x, -0.2, 0.05, [[0.035, 0], [0.04, 0.03], [0.04, 0.13], [0.02, 0.14], [0, 0.14]], DARK, 12); b.quad([x - 0.024, -0.198, 0.026], [x + 0.024, -0.198, 0.026], [x + 0.024, -0.198, 0.074], [x - 0.024, -0.198, 0.074], lamp(0xfff0d8, 1)); } });
const cassette = made(22, b => { box(b, -0.45, 0.45, -0.04, 0, -0.45, 0.45, WHITE, 0.01, "t"); for (let i = -0.24; i < 0.25; i += 0.06) box(b, -0.26, 0.26, -0.046, -0.04, i, i + 0.03, paint(0x9a9c9c, 0.6), 0, "t"); });
/** Notices stuck to the inside of a window; z = 0 is the glass. */
const notices = made(23, (b, d) => { for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { if (d.chance(0.12)) continue; const x = -0.62 + i * 0.25, y = 0.75 + j * 0.34; front(b, x, x + 0.22, y, y + 0.31, -0.004, pictured(SHEETS.notices, 0.12, 0.6), cellOf("notices", d)); } });
/** Paper strips of dishes along a wall. */
const strips = made(24, (b, d) => { for (let i = 0; i < 10; i++) { const x = -0.6 + i * 0.12, y = 1.7 + d.range(-0.01, 0.01); front(b, x, x + 0.095, y, y + 0.36, 0.006, pictured(SHEETS.menus, 0, 0.8), menuTicket(2,i)); } });
const cartons = made(25, (b, d) => { let y = 0; for (let i = 0; i < 4; i++) { const w = d.range(0.2, 0.28), h = d.range(0.2, 0.32), x = d.range(-0.05, 0.05); box(b, x - w, x + w, y, y + h, -0.2, 0.2, KRAFT, 0.004, i ? "" : "d"); box(b, x - 0.03, x + 0.03, y + h, y + h + 0.001, -0.2, 0.2, paint(0xc8b48a, 0.3)); y += h; } });

const skin = P.cream, body = blend(0.03, ellipsoid(0.155, 0.2, 0.1).at(0, 1.3, 0), ellipsoid(0.12, 0.16, 0.09).at(0, 1.08, 0), ellipsoid(0.165, 0.14, 0.12).at(0, 0.93, 0), cylinder(0.042, 0.14).at(0, 1.52, 0), ellipsoid(0.075, 0.11, 0.09).at(0, 1.66, 0.01), ...[-1, 1].flatMap(s => [tube([[s * 0.17, 1.42, 0], [s * 0.23, 1.15, 0], [s * 0.21, 0.88, 0.06]], [0.045, 0.036, 0.024]), tube([[s * 0.08, 0.9, 0], [s * 0.09, 0.5, 0.01], [s * 0.1, 0.08, 0]], [0.082, 0.052, 0.032])])).paint(skin);
const mannequin: Piece = { field: union(body, blend(0.02, ellipsoid(0.175, 0.22, 0.125).at(0, 1.29, 0), ellipsoid(0.178, 0.21, 0.138).at(0, 1.02, 0), ...[-1, 1].map(s => tube([[s * 0.16, 1.43, 0], [s * 0.235, 1.15, 0], [s * 0.22, 0.95, 0.05]], [0.062, 0.055, 0.05]))).displace((x, y, z) => 0.006 * Math.sin(y * 34 + x * 20) + 0.004 * Math.sin(z * 60 + y * 12), 0.01).paint(P.cloth), blend(0.02, ellipsoid(0.172, 0.17, 0.134).at(0, 0.91, 0), ...[-1, 1].map(s => tube([[s * 0.08, 0.86, 0], [s * 0.092, 0.5, 0.01], [s * 0.1, 0.12, 0]], [0.1, 0.075, 0.062]))).displace((_, y, z) => 0.004 * Math.sin(y * 50 + z * 25), 0.006).paint(P.dark), sphere(0.001).at(0, 0, 0), cylinder(0.2, 0.015, { r: 0.004 }).at(0, 0.008, 0).paint(P.stainless)), cell: 0.009 };
/** Glass, a metre by a metre round its middle: see `Glass` in stream.ts. From afar it is a dark pane with a room in it. */
const pane = made(26, b => { b.quad([-0.5, -0.5, 0], [0.5, -0.5, 0], [0.5, 0.5, 0], [-0.5, 0.5, 0], look(0x1c2326, SHOPGLASS, 0.05)); });

export const interior: Record<string, Piece> = {
  "in.gondola": gondola(1), "in.gondola2": gondola(2), "in.stand": stand(31), "in.stand2": stand(32), "in.stand3": stand(33), "in.wagon": wagon(34), "in.wagon2": wagon(35), "in.wall": wall(3), "in.wall2": wall(4), "in.wall3": wall(5), "in.wall4": wall(14), "in.liquor": wall(6, "liquor"), "in.liquor2": wall(7, "liquor"), "in.liquor3": wall(9, "liquor"), "in.liquor4": wall(15, "liquor"), "in.books": wall(8, "spines"), "in.books2": wall(13, "spines"), "in.covers": wall(10, "covers"), "in.covers2": wall(11, "covers"), "in.covers3": wall(12, "covers"), "in.gondola3": gondola(16), "in.fridge": fridge, "in.counter": counter, "in.bar": bar, "in.table": table, "in.stool": stool,
  "in.rack": rack(13), "in.rack2": rack(14), "in.rack3": rack(16), "in.folded": folded, "in.desk": desk, "in.sofa": sofa, "in.panel": panel, "in.pendant": pendant, "in.spots": spots, "in.cassette": cassette, "in.notices": notices, "in.strips": strips, "in.cartons": cartons, "in.mannequin": mannequin, "glass.pane": pane,
};
