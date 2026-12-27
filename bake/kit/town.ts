// What shops and streets put out: banners on poles, cases with what one can eat, troughs with hedges, boards with the map of the
// quarter, banners on the lamps, and what stands on a plinth in a square.
import { blend, box, cylinder, ellipsoid, polygon, rect, sphere, torus, tube, union, type Field, type Vec3 } from "@threert/sculpt";
import { Builder, look, type Look } from "../city/build.ts";
import { Dice } from "../city/data.ts";
import { layer } from "../layers.ts";
import { P } from "../mats.ts";
import type { Piece } from "./index.ts";

const { PI, cos, sin } = Math;
/** のぼり: a long cloth on a pole with an arm, in a foot filled with water. The cloth is at x 0.02 to 0.6, y 0.72 to 2.5. */
const nobori = union(blend(0.02, box(0.4, 0.09, 0.4, 0.04).at(0, 0.05, 0), cylinder(0.05, 0.16, { axis: "y", r: 0.01 }).at(0, 0.12, 0)).paint(P.black), tube([[0, 0.1, 0], [0, 2.62, 0]], 0.012).paint(P.white), tube([[0, 2.53, 0], [0.62, 2.53, 0]], 0.008).paint(P.white), sphere(0.02).at(0, 2.63, 0).paint(P.white),
  box(0.58, 1.78, 0.007, 0.003).at(0.31, 1.61, 0).warp("z", (x, y) => 0.028 * sin(x * 7 + y * 2.2) * Math.min(1, x * 2.4), 0.03, 0.3).paint(P.cloth), ...[0.95, 1.4, 1.85, 2.3].map(y => box(0.05, 0.05, 0.012, 0.003).at(0.01, y, 0).paint(P.cloth)));
/** A case on legs with plates of wax food behind its glass. */
const showcase = (() => {
  const dish = (x: number, y: number, r: number, top: number) => [cylinder(r, 0.02, { axis: "y", r: 0.006 }).at(x, y, 0.02).paint(P.porcelain), ellipsoid(r * 0.72, 0.035, r * 0.72).at(x, y + 0.02, 0.02).paint(top)], food = [P.orange, P.brown, P.yellow, P.green, P.red, P.cream], plates: Field[] = [];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) plates.push(...dish(-0.36 + i * 0.24 + (j % 2) * 0.02, 0.72 + j * 0.31, 0.085 + 0.012 * ((i * 7 + j * 3) % 3), food[(i * 5 + j * 3) % 6]), box(0.07, 0.035, 0.004).turn("x", -0.4).at(-0.36 + i * 0.24, 0.725 + j * 0.31, 0.135).paint(P.white));
  return union(box(1.08, 0.6, 0.36, 0.01).at(0, 0.3, 0).paint(P.woodDark), rect(1.08, 1.0, 0.004).outline(0.045).extrude(0.36, { r: 0.004 }).at(0, 1.1, 0).paint(P.woodDark), box(1.0, 0.92, 0.012).at(0, 1.1, -0.165).paint(P.cream), ...[0, 1, 2].map(j => box(1.0, 0.012, 0.3).at(0, 0.7 + j * 0.31, 0).paint(P.white)), box(0.98, 0.03, 0.05, 0.004).at(0, 1.56, 0.1).paint(P.lampWarm), ...plates);
})();
/** A trough of cast concrete. What grows in it is put there. */
const trough = union(blend(0.01, box(1.8, 0.4, 0.62, 0.02).at(0, 0.25, 0), box(1.86, 0.07, 0.68, 0.02).at(0, 0.44, 0)).cut(box(1.68, 0.2, 0.5, 0.01).at(0, 0.5, 0)).paint(P.tintConcrete), ...[-0.62, 0.62].map(x => box(0.3, 0.07, 0.5, 0.006).at(x, 0.035, 0).paint(P.concreteDark)), box(1.7, 0.04, 0.52).at(0, 0.4, 0).paint(P.soil), ...Array.from({ length: 11 }, (_, i) => box(0.05, 0.27, 0.02, 0.008).at(-0.8 + i * 0.16, 0.24, 0.312).paint(P.tintConcrete)));
/** The map of the quarter, in a frame of steel with a light in its hood. Its face is at z 0.085, 1.2 by 1.3 round 1.35. */
const map = union(...[-0.66, 0.66].map(x => box(0.09, 2.2, 0.09, 0.01).at(x, 1.1, 0).paint(P.steel)), box(1.25, 1.42, 0.12, 0.006).at(0, 1.36, 0).paint(P.dark), box(1.18, 1.28, 0.006).at(0, 1.33, 0.063).paint(P.cream), blend(0.01, box(1.5, 0.12, 0.3, 0.02).at(0, 2.2, 0.03)).paint(P.steel), box(1.2, 0.02, 0.05).at(0, 2.13, 0.12).paint(P.lampWhite), box(1.25, 0.12, 0.125, 0.004).at(0, 2.02, 0).paint(P.blue));
/** Two arms and a cloth on the shaft of a lamp, which is at the origin. Cloth: x 0.12 to 0.62, y 0 to 1.5. */
const banner = union(...[0.02, 1.5].map(y => tube([[0, y, 0], [0.68, y, 0]], 0.011).paint(P.black)), ...[0.02, 1.5].map(y => cylinder(0.075, 0.06, { axis: "y", r: 0.006 }).at(0, y, 0).paint(P.black)), box(0.5, 1.44, 0.007, 0.003).at(0.37, 0.76, 0).warp("z", (x, y) => 0.012 * sin(y * 4 + x * 5), 0.02, 0.15).paint(P.cloth));

/** Four of the tiles with bars, in a row. */
/** Tiles that lead along a pavement: four bars each, the way one walks. Made of few triangles, as there are ten thousand of them. */
const leading = (n: number): Piece => ({ mesh: () => {
  const b = new Builder(0, 0), d = new Dice(n, 7), top = 0.010, up = 0.0155; for (let k = 0; k < n; k++) {
    const x = (k - (n - 1) / 2) * 0.3, t = d.range(0.86, 1.08), m: Look = { ...look(0xc79a35, layer.concrete, 0.82), tint: [199 * t, 154 * t, 53 * t].map(Math.round) as Look["tint"] }, worn: Look = { ...m, tint: [214 * t, 172 * t, 78 * t].map(v => Math.min(255, Math.round(v))) as Look["tint"] }, E = 0.1485;
    b.quad([x - E, top, E], [x + E, top, E], [x + E, top, -E], [x - E, top, -E], m); for (const [u, w] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = [x + u * E - w * E, w * E + u * E], c = [x + u * E + w * E, w * E - u * E]; b.quad([a[0], -0.03, a[1]], [c[0], -0.03, c[1]], [c[0], top, c[1]], [a[0], top, a[1]], { ...m, cavity: 90 }); }
    for (let i = 0; i < 4; i++) { const z = (i - 1.5) * 0.075, L = 0.136, w0 = 0.0125, w1 = 0.0085, l1 = L - 0.004; b.quad([x - l1, up, z + w1], [x + l1, up, z + w1], [x + l1, up, z - w1], [x - l1, up, z - w1], worn); b.quad([x - L, top, z + w0], [x + L, top, z + w0], [x + l1, up, z + w1], [x - l1, up, z + w1], m); b.quad([x + L, top, z - w0], [x - L, top, z - w0], [x - l1, up, z - w1], [x + l1, up, z - w1], m); b.quad([x + L, top, z + w0], [x + L, top, z - w0], [x + l1, up, z - w1], [x + l1, up, z + w1], m); b.quad([x - L, top, z - w0], [x - L, top, z + w0], [x - l1, up, z + w1], [x - l1, up, z - w1], m); }
  } return b.mesh();
} });

// ---- on plinths

const plinth = (w: number, h: number, d: number) => union(box(w + 0.24, 0.16, d + 0.24, 0.012).at(0, 0.08, 0), box(w + 0.1, 0.08, d + 0.1, 0.03).at(0, 0.2, 0), box(w, h - 0.3, d, 0.006).at(0, 0.2 + (h - 0.3) / 2, 0), box(w + 0.12, 0.09, d + 0.12, 0.02).at(0, h - 0.06, 0)).paint(P.stone);
/** A dog that sits and waits, in bronze. */
const dog = (() => {
  const g = (r: Vec3, at: Vec3, x = 0) => ellipsoid(r[0], r[1], r[2]).turn("x", x).at(at[0], at[1], at[2]), leg = (s: number) => blend(0.03, tube([[s * 0.095, 0.5, 0.17], [s * 0.1, 0.27, 0.2], [s * 0.1, 0.05, 0.2]], 0.048), ellipsoid(0.055, 0.036, 0.085).at(s * 0.1, 0.036, 0.235)), hind = (s: number) => blend(0.03, ellipsoid(0.085, 0.17, 0.17).turn("x", 0.5).at(s * 0.135, 0.17, -0.1), ellipsoid(0.055, 0.04, 0.14).at(s * 0.15, 0.04, 0.03));
  const body = blend(0.07, g([0.16, 0.3, 0.17], [0, 0.4, 0.02], 0.36), g([0.18, 0.18, 0.2], [0, 0.18, -0.12]), g([0.165, 0.2, 0.15], [0, 0.6, 0.12], 0.12)), head = blend(0.03, ellipsoid(0.115, 0.105, 0.115).at(0, 0.86, 0.17), blend(0.025, ellipsoid(0.062, 0.05, 0.1).at(0, 0.825, 0.29), ellipsoid(0.05, 0.042, 0.07).at(0, 0.82, 0.36), sphere(0.024).at(0, 0.848, 0.43)), g([0.15, 0.14, 0.13], [0, 0.72, 0.12], 0.3), ...[-1, 1].map(s => polygon([[-0.05, 0], [0.05, 0], [0.01, 0.075], [-0.01, 0.075]]).round(0.01).extrude(0.036, { r: 0.012 }).turn("x", s > 0 ? 0.35 : 1.5).turn("z", -s * 0.42).at(s * 0.088, s > 0 ? 0.925 : 0.945, s > 0 ? 0.13 : 0.12))), tail = tube([[0, 0.1, -0.24], [0, 0.22, -0.36], [0.02, 0.36, -0.38], [0.05, 0.43, -0.28], [0.07, 0.37, -0.2], [0.075, 0.3, -0.24]], 0.062);
  return blend(0.04, body, head, leg(-1), leg(1), hind(-1), hind(1), tail).cut(union(...[-1, 1].map(s => sphere(0.012).at(s * 0.045, 0.885, 0.272)))).scale(1.15);
})();
const waiting = union(plinth(0.9, 1.55, 1.1), dog.at(0, 1.53, 0).paint(P.iron), box(0.5, 0.24, 0.02, 0.004).at(0, 0.85, 0.555).paint(P.copper));
/** A band that returns into itself. */
const knot = (() => { const line: Vec3[] = Array.from({ length: 97 }, (_, i) => { const t = i / 96 * 2 * PI, r = 0.42 + 0.2 * cos(3 * t); return [r * cos(2 * t), 0.36 * sin(3 * t) + 0.75, r * sin(2 * t)]; }); return union(plinth(1.0, 0.85, 1.0), union(tube(line, 0.085), cylinder(0.05, 0.3, { axis: "y" }).at(0, 0.12, 0)).at(0, 0.84, 0).paint(P.stainless)); })();
const clock = union(cylinder(0.2, 0.3, { axis: "y", r: 0.02 }).at(0, 0.15, 0), cylinder(0.07, 3.3, { axis: "y" }).at(0, 1.8, 0), torus(0.09, 0.03, "y").at(0, 0.42, 0), torus(0.09, 0.02, "y").at(0, 3.1, 0), blend(0.02, box(0.62, 0.62, 0.62, 0.05).at(0, 3.75, 0), box(0.72, 0.06, 0.72, 0.02).at(0, 4.08, 0), sphere(0.07).at(0, 4.16, 0))).paint(P.dark);
const faces = union(...[0, 1, 2, 3].map(k => union(cylinder(0.25, 0.02, { axis: "z", r: 0.004 }).at(0, 3.75, 0.315).paint(P.lampWhite), torus(0.255, 0.016, "z").at(0, 3.75, 0.32).paint(P.steel), box(0.024, 0.13, 0.008).turn("z", -0.9).at(0.045, 3.785, 0.331).paint(P.black), box(0.018, 0.19, 0.008).turn("z", 0.35).at(-0.03, 3.835, 0.333).paint(P.black), ...Array.from({ length: 12 }, (_, i) => box(0.012, i % 3 ? 0.025 : 0.045, 0.006).at(0, 0.215, 0).turn("z", i * PI / 6).at(0, 3.75, 0.328).paint(P.black))).turn("y", k * PI / 2)));

export const town: Record<string, Piece> = {
  "road.bars4": leading(4), "road.bars": leading(1), "prop.nobori": { field: nobori, cell: 0.005 }, "shop.case": { field: showcase, cell: 0.005 }, "open.trough": { field: trough, cell: 0.007 }, "open.map": { field: map, cell: 0.007 }, "lamp.banner": { field: banner, cell: 0.005 },
  "art.dog": { field: waiting, cell: 0.007 }, "art.knot": { field: knot, cell: 0.008 }, "open.clock": { field: union(clock, faces), cell: 0.006 },
};
