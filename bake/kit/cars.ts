// Vehicles, sculpted: three profiles (side, plan, front) meet in the body, then windows, gaps, lamps and wheels are cut
// and set. x is the length with the front at +x, y up from the road, z the width.
import { blend, box, circle, cylinder, polygon, rect, sphere, torus, tube, union, type Field, type Vec2, type Vec3 } from "@threert/sculpt";
import { P } from "../mats.ts";
import { AUTOS, auto, has } from "./autos.ts";
import type { Piece } from "./index.ts";
import { FIRMS, KINDS, PLATES, STRIPE } from "./numbers.ts";
import { joined } from "./piece.ts";
import { Plate, words } from "./roadsigns.ts";

type Window = Vec2[];
type Spec = {
  L: number; W: number;
  /** Side outlines of the body below the windows and of the cabin, from the front low corner on. */
  body: Vec2[]; cabin: Vec2[];
  /** How far the cabin leans in at the top on each side, and how much the plan tapers at the nose and tail. */
  lean: number; nose: number; tail: number; round?: number;
  side: Window[]; front?: [number, number]; rear?: [number, number];
  /** Wheel positions, radius, width. */
  axles: number[]; r: number; tyre?: number;
  doors: number[]; belt: number; sill: number; handles: number[];
  lampY: number; lampH?: number; extra?: Field[]; paint?: number; mirror: [number, number];
  /** A car with a tailgate as high as itself: tall lamps beside it, a window that is wiped, a brow over it. */
  tall?: boolean;
  /** The rail that a sliding door runs in, from front to back. Height of the plate behind. */
  slide?: Vec2; plate?: number;
};
/** A front view, [across, up], along the length. */
const section = (p: Vec2[], length: number, r = 0) => (r ? polygon(p.map(([z, y]): Vec2 => [y, z])).round(r) : polygon(p.map(([z, y]): Vec2 => [y, z]))).extrude(length, { axis: "x" });
const prism = (p: Vec2[], w: number, r = 0.03) => polygon(p).round(r).extrude(w);
/** Cars that drive have wheels of their own, which turn; those that stand are of one piece. */
let whole = true;
const fixed = (wheels: () => Field[]) => whole ? wheels() : [];
export const wheel = (r: number, w: number) => union(
  cylinder(r, w, { axis: "z", r: 0.03 }).cut(cylinder(r * 0.68, w * 2, { axis: "z" })).cut(box(0.012, 0.02, w).at(0, r, 0).around("z", 40)).cut(torus(r, 0.005, "z").at(0, 0, w * 0.2).mirror("z")).paint(P.rubber),
  cylinder(r * 0.69, w * 0.86, { axis: "z", r: 0.008 }).cut(cylinder(r * 0.63, w, { axis: "z", r: 0.02 }).at(0, 0, w * 0.62)).paint(P.stainless),
  blend(0.012, cylinder(r * 0.17, w * 0.62, { axis: "z", r: 0.008 }), box(r * 0.1, r * 0.62, 0.03, 0.01).at(0, r * 0.35, w * 0.27).around("z", 9)).paint(P.stainless),
  cylinder(0.009, 0.02, { axis: "z", r: 0.003 }).at(0, r * 0.11, w * 0.32).around("z", 5).paint(P.steel), cylinder(r * 0.6, 0.02, { axis: "z" }).paint(P.black));

/** Middle of a number plate: where along the car, how high; which way it looks. */
type Plates = [x: number, y: number, way: 1 | -1, z?: number][];
function car(s: Spec): { field: Field; plates: Plates } {
  const { L, W } = s, R = s.round ?? 0.09, half = W / 2;
  // Plan: a rounded rectangle, drawn in at the ends.
  const plan = polygon([[L / 2, half - s.nose], [L / 2 - 0.45, half - s.nose * 0.25], [L / 2 - 1.0, half], [-L / 2 + 0.9, half], [-L / 2 + 0.3, half - s.tail * 0.4], [-L / 2, half - s.tail], [-L / 2, -half + s.tail], [-L / 2 + 0.3, -half + s.tail * 0.4], [-L / 2 + 0.9, -half], [L / 2 - 1.0, -half], [L / 2 - 0.45, -half + s.nose * 0.25], [L / 2, -half + s.nose]]).round(0.12).extrude(6).turn("x", Math.PI / 2).at(0, 1, 0);
  const top = Math.max(...s.cabin.map(p => p[1])), lower = prism(s.body, W * 2, 0.05).and(plan, R)
    .and(section([[-half + 0.05, 0], [half - 0.05, 0], [half, s.sill + 0.22], [half, s.belt - 0.12], [half - 0.035, s.belt + 0.03], [half - 0.09, top + 1], [-half + 0.09, top + 1], [-half + 0.035, s.belt + 0.03], [-half, s.belt - 0.12], [-half, s.sill + 0.22]], L * 2), 0.04);
  const cabin = prism(s.cabin, W * 2, 0.07).and(plan, R).and(section([[-half + 0.035, 0], [half - 0.035, 0], [half - 0.035, s.belt], [half - s.lean, top - 0.06], [half - s.lean - 0.18, top + 0.015], [-half + s.lean + 0.18, top + 0.015], [-half + s.lean, top - 0.06], [-half + 0.035, s.belt]], L * 2), 0.05);
  const solid = blend(0.035, lower, cabin), skin = solid.grow(-0.017), body = s.paint ?? P.carPaint;
  // Glass: 13 mm behind the skin, more than a cell, so that its frame has clean edges. Sides, then what faces forward and back between the pillars.
  const wide = half - s.lean - 0.05, windows: Field[] = s.side.map(p => prism(p, W * 3, 0.035));
  const across = (y0: number, y1: number, sign: number) => section([[-half + 0.14, y0], [half - 0.14, y0], [wide - 0.04, y1], [-wide + 0.04, y1]], L / 2 + 1, 0.05).at(sign * (L / 4 + 0.5 + 0.02), 0, 0);
  if (s.front) windows.push(across(s.front[0], s.front[1], 1)); if (s.rear) windows.push(across(s.rear[0], s.rear[1], -1));
  const open = union(...windows), gaps = union(...s.doors.map(x => box(0.007, s.belt - s.sill + 0.02, W * 2).at(x, (s.belt + s.sill) / 2, 0)), box(Math.abs(s.doors[0] - s.doors[s.doors.length - 1]), 0.007, W * 2).at((s.doors[0] + s.doors[s.doors.length - 1]) / 2, s.sill, 0),
    box(0.007, 0.5, W * 0.84).at(L / 2 - 0.62, s.lampY + 0.3, 0), rect(0.006, 0.006).extrude(W * 0.8).at(-L / 2, s.lampY + 0.05, 0));
  const arches = s.axles.flatMap(x => [cylinder(s.r + 0.055, W + 1, { axis: "z", r: 0.01 }).at(x, s.r, 0)]), liners = s.axles.map(x => cylinder(s.r + 0.055, W - 0.5, { axis: "z" }).at(x, s.r, 0).paint(P.black));
  // Behind: the seams of the tailgate or the lid, the hollow that the plate lies in.
  const end = -L / 2, behind = s.plate ?? s.lampY - 0.1, low = s.lampY - 0.34, gate: Vec2 = s.tall ? [low + 0.13, top - 0.05] : [low + 0.13, s.belt + 0.2];
  const seams = union(rect(gate[1] - gate[0], s.tall ? W - 0.3 : W - 0.62, 0.05).outline(0.008).extrude(0.9, { axis: "x" }).at(end, (gate[0] + gate[1]) / 2, 0), ...(s.slide ? [box(s.slide[0] - s.slide[1], 0.022, W * 2).at((s.slide[0] + s.slide[1]) / 2, s.belt - 0.16, 0)] : []), circle(0.075).outline(0.007).extrude(1, { axis: "z" }).at(end + 0.78, s.belt - 0.22, half));
  const hollow = box(0.06, 0.2, 0.42, 0.02).at(end, behind, 0);
  const lamp = (x: number, z: number) => box(0.5, s.lampH ?? 0.15, 0.4, 0.04).at(x, s.lampY, z), heads = union(lamp(L / 2 - 0.1, half - 0.17), lamp(L / 2 - 0.1, -half + 0.17)), tailH = s.tall ? 0.46 : (s.lampH ?? 0.15) * 1.5, tailW = s.tall ? 0.19 : 0.36, tailY = s.tall ? s.belt - 0.16 : s.lampY + 0.12;
  const tails = box(0.3, tailH, tailW, 0.03).at(end, tailY, half - tailW / 2 + 0.02).mirror("z"), part = (from: number, to: number) => s.tall ? box(1, tailH * (to - from), W * 2).at(end, tailY + tailH * ((from + to) / 2 - 0.5), 0) : box(1, 1, tailW * (to - from)).at(end, tailY, half - tailW * (1 - (from + to) / 2) + 0.02).mirror("z");
  const shell = solid.cut(open).cut(hollow).cut(gaps.cut(skin)).cut(seams.cut(skin)).cut(union(...arches)).cut(heads.cut(solid.grow(-0.02))).cut(tails.cut(solid.grow(-0.012)));
  const nose = L / 2, tail = solid.grow(-0.003).and(tails).cut(solid.grow(-0.03));
  /** What lies on the skin: a band of a thickness wherever `where` is. */
  const on = (t: number, where: Field) => solid.grow(t).and(where).cut(solid.grow(-0.02));
  const stripe = (x: number, y: number, z: number, long: number, wide: number, turn = 0) => box(0.9, wide, long, 0.003).turn("x", turn).at(x, y, z);
  const field = union(
    shell.paint(body), solid.grow(-0.013).and(open).cut(solid.grow(-0.036)).paint(P.carGlass), solid.grow(-0.036).cut(union(...arches)).and(box(L * 2, 4, W * 2).at(0, 2.02 - 0.0, 0)).paint(P.black), ...liners.map(l => l.and(solid.grow(-0.05))),
    solid.grow(-0.006).and(heads).cut(solid.grow(-0.03)).paint(P.headlamp), on(-0.001, cylinder(0.045, 0.6, { axis: "x" }).at(nose - 0.1, s.lampY, half - 0.2).mirror("z")).paint(P.stainless), tail.cut(part(0.02, 0.2)).cut(part(0.24, 0.42)).paint(P.tailLamp), tail.and(part(0.02, 0.2)).paint(P.headlamp), tail.and(part(0.24, 0.42)).paint(P.orange),
    // Behind: bumper, its dark lower lip, reflectors, the hollow of the plate with its brow, a badge, the pipe.
    on(0.016, box(0.5, 0.2, W + 1, 0.03).at(end + 0.02, low, 0)).cut(union(...arches)).paint(body), on(0.01, box(0.5, 0.09, W * 0.72, 0.02).at(end + 0.02, low - 0.15, 0)).cut(union(...arches)).paint(P.black),
    ...[-1, 1].map(z => on(0.021, box(0.4, 0.035, 0.15, 0.01).at(end, low + 0.03, z * (half - 0.24))).paint(P.tailLamp)),
    hollow.grow(0.002).and(solid).cut(box(0.12, 0.186, 0.4, 0.015).at(end - 0.036, behind, 0)).paint(P.black), on(0.012, box(0.4, 0.026, 0.52, 0.01).at(end, behind + 0.118, 0)).paint(P.stainless), on(0.008, circle(0.042).outline(0.012).extrude(0.4, { axis: "x" }).at(end, behind + 0.2, 0)).paint(P.stainless),
    cylinder(0.028, 0.16, { axis: "x", r: 0.004 }).cut(cylinder(0.022, 0.1, { axis: "x" }).at(-0.08, 0, 0)).at(end + 0.09, low - 0.17, half - 0.42).paint(P.steel),
    ...(s.tall && s.rear ? [
      // The brow over the window with the third brake lamp in it, the wiper.
      on(0.028, box(0.42, 0.07, W * 0.74, 0.02).at(end + 0.1, top - 0.055, 0)).paint(body), on(0.032, box(0.4, 0.022, 0.3, 0.006).at(end + 0.02, top - 0.06, 0)).paint(P.tailLamp),
      on(0.012, stripe(end, s.rear[0] + 0.07, 0.12, 0.46, 0.016, 0.12)).paint(P.black), on(0.03, cylinder(0.026, 0.9, { axis: "x" }).at(end, s.rear[0] + 0.03, -0.1)).paint(P.black)] : []),
    ...(s.front ? [-0.34, 0.2].map(z => on(0.012, stripe(nose - 0.4, s.front![0] + 0.05, z, 0.5, 0.015, -0.09).and(box(L, 9, 9).at(L / 2 + 0.3, 0, 0))).paint(P.black)) : []), box(0.17, 0.09, 0.035, 0.016).at(Math.min(...s.cabin.filter(q => q[1] > top - 0.05).map(q => q[0])) + 0.16, top + 0.005, 0).paint(body),
    // Bumpers, grille, plates, wipers.
    solid.grow(0.012).and(box(0.42, 0.17, W + 1, 0.02).at(nose - 0.08, s.lampY - 0.29, 0)).cut(union(...arches)).cut(solid.grow(-0.04)).paint(body), box(0.05, 0.012, W * 0.44, 0.004).repeat("y", 0.03, 4).at(nose - 0.035, s.lampY - 0.03, 0).and(solid.grow(0.004)).paint(P.stainless), box(0.03, 0.1, W * 0.55, 0.01).at(nose - 0.01, s.lampY - 0.33, 0).paint(P.black),
    // Sides: handles, a rubbing strip, mirrors.
    ...s.handles.flatMap(x => [-1, 1].map(z => box(0.15, 0.026, 0.024, 0.01).at(x, s.belt - 0.1, z * (half + 0.004)).paint(body))), box(L * 0.42, 0.03, 0.01, 0.004).at(-0.05, s.sill + 0.3, half - 0.0).mirror("z").paint(P.black),
    ...[-1, 1].map(z => union(box(0.1, 0.13, 0.17, 0.035).at(s.mirror[0], s.mirror[1], z * (half + 0.1)).paint(body), box(0.01, 0.1, 0.14, 0.004).at(s.mirror[0] - 0.05, s.mirror[1], z * (half + 0.1)).paint(P.stainless), tube([[s.mirror[0] + 0.02, s.mirror[1] - 0.05, z * (half - 0.05)], [s.mirror[0], s.mirror[1] - 0.04, z * (half + 0.06)]], 0.016).paint(P.black))),
    ...fixed(() => s.axles.flatMap(x => [-1, 1].map(z => { const w = wheel(s.r, s.tyre ?? 0.19); return (z < 0 ? w.turn("y", Math.PI) : w).at(x, s.r, z * (half - (s.tyre ?? 0.19) / 2 - 0.02)); }))), box(L * 0.8, 0.1, W * 0.6).at(0, 0.24, 0).paint(P.black), ...(s.extra ?? []));
  return { field, plates: [[nose + 0.016, s.lampY - 0.24, 1], [end + 0.008, behind, -1]] };
}

const make = () => {
const taxi = car({ L: 4.4, W: 1.695, nose: 0.2, tail: 0.1, lean: 0.17, belt: 1.02, sill: 0.3, r: 0.305, axles: [1.36, -1.39], lampY: 0.75, lampH: 0.17, mirror: [0.92, 1.12],
  body: [[2.2, 0.22], [2.2, 0.72], [2.08, 0.9], [1.22, 1.06], [-2.12, 1.1], [-2.2, 0.9], [-2.2, 0.24], [-1.9, 0.17], [1.9, 0.17]], cabin: [[1.42, 0.95], [0.62, 1.62], [0.25, 1.73], [-1.55, 1.74], [-1.95, 1.64], [-2.14, 1.05], [-2.1, 0.9]],
  side: [[[1.05, 1.08], [0.6, 1.5], [0.08, 1.58], [0.08, 1.07]], [[0.0, 1.07], [0.0, 1.59], [-0.95, 1.6], [-0.95, 1.07]], [[-1.05, 1.08], [-1.05, 1.59], [-1.55, 1.57], [-1.85, 1.12]]], front: [1.12, 1.62], rear: [1.14, 1.6], doors: [1.02, 0.04, -1.0], handles: [0.17, -0.85], round: 0.12,
  extra: [box(0.17, 0.12, 0.42, 0.045).at(0.35, 1.8, 0).paint(P.cabLamp), box(0.2, 0.02, 0.5, 0.008).at(0.35, 1.745, 0).paint(P.black), box(0.02, 0.1, 0.24, 0.004).at(1.02, 1.16, -0.45).paint(P.lampRed)] });
const sedan = car({ L: 4.62, W: 1.78, nose: 0.26, tail: 0.16, lean: 0.24, belt: 0.94, sill: 0.27, r: 0.325, axles: [1.4, -1.33], lampY: 0.68, lampH: 0.12, mirror: [0.72, 1.02],
  body: [[2.31, 0.2], [2.31, 0.58], [2.12, 0.78], [0.95, 0.95], [-1.7, 1.02], [-2.24, 0.97], [-2.31, 0.8], [-2.28, 0.26], [-1.95, 0.16], [1.95, 0.16]], cabin: [[1.18, 0.85], [0.2, 1.38], [-0.15, 1.46], [-0.85, 1.45], [-1.88, 1.0], [-1.7, 0.85]],
  side: [[[0.82, 0.99], [0.22, 1.31], [-0.12, 1.37], [-0.12, 0.98]], [[-0.21, 0.98], [-0.21, 1.375], [-0.85, 1.35], [-1.36, 1.05]]], front: [1.0, 1.38], rear: [1.05, 1.38], doors: [0.92, -0.17, -1.12], handles: [-0.05, -1.0], round: 0.16 });
const kei = car({ L: 3.395, W: 1.475, nose: 0.12, tail: 0.05, lean: 0.12, belt: 1.05, sill: 0.27, r: 0.28, axles: [1.22, -1.24], tyre: 0.155, lampY: 0.83, lampH: 0.22, mirror: [0.83, 1.14],
  body: [[1.7, 0.2], [1.7, 0.86], [1.6, 1.02], [1.2, 1.1], [-1.66, 1.12], [-1.7, 0.95], [-1.7, 0.22], [-1.5, 0.16], [1.5, 0.16]], cabin: [[1.36, 1.0], [0.84, 1.68], [0.6, 1.76], [-1.5, 1.78], [-1.65, 1.7], [-1.69, 1.05]],
  side: [[[1.0, 1.12], [0.72, 1.58], [0.02, 1.62], [0.02, 1.1]], [[-0.07, 1.1], [-0.07, 1.63], [-0.95, 1.63], [-0.95, 1.1]], [[-1.04, 1.12], [-1.04, 1.62], [-1.5, 1.6], [-1.52, 1.14]]], front: [1.14, 1.68], rear: [1.16, 1.66], doors: [1.0, -0.02, -1.0], handles: [0.1, -0.13], round: 0.1, tall: true, plate: 0.8 });
const van = car({ L: 4.695, W: 1.695, nose: 0.16, tail: 0.04, lean: 0.13, belt: 1.12, sill: 0.33, r: 0.33, axles: [1.2, -1.37], lampY: 0.82, lampH: 0.2, mirror: [1.62, 1.3],
  body: [[2.34, 0.24], [2.35, 0.8], [2.24, 1.06], [1.9, 1.16], [-2.3, 1.18], [-2.35, 1.0], [-2.35, 0.25], [-2.1, 0.19], [2.1, 0.19]], cabin: [[2.06, 1.0], [1.42, 1.86], [1.2, 1.97], [-2.2, 1.98], [-2.31, 1.9], [-2.34, 1.05]],
  side: [[[1.72, 1.2], [1.28, 1.76], [0.62, 1.8], [0.62, 1.17]], [[0.5, 1.2], [0.5, 1.8], [-0.62, 1.8], [-0.62, 1.2]], [[-0.74, 1.2], [-0.74, 1.8], [-2.05, 1.8], [-2.08, 1.2]]], front: [1.2, 1.84], rear: [1.24, 1.84], doors: [1.7, 0.56, -0.68], handles: [0.72, 0.42], round: 0.08, tall: true, plate: 0.86, slide: [-0.7, -2.0] });
const minivan = car({ L: 4.95, W: 1.85, nose: 0.24, tail: 0.1, lean: 0.18, belt: 1.12, sill: 0.27, r: 0.35, axles: [1.52, -1.48], tyre: 0.22, lampY: 0.82, lampH: 0.16, mirror: [1.15, 1.22],
  body: [[2.47, 0.2], [2.47, 0.86], [2.3, 1.02], [1.5, 1.14], [-2.4, 1.18], [-2.47, 0.95], [-2.47, 0.24], [-2.2, 0.17], [2.15, 0.17]], cabin: [[1.86, 1.0], [0.95, 1.78], [0.55, 1.9], [-1.95, 1.93], [-2.3, 1.84], [-2.44, 1.1]],
  side: [[[1.35, 1.17], [0.85, 1.65], [0.3, 1.74], [0.3, 1.16]], [[0.2, 1.16], [0.2, 1.75], [-1.0, 1.77], [-1.0, 1.16]], [[-1.1, 1.17], [-1.1, 1.77], [-1.95, 1.75], [-2.2, 1.24]]], front: [1.2, 1.76], rear: [1.24, 1.78], doors: [1.32, 0.25, -1.05], handles: [0.4, 0.1], round: 0.12, tall: true, plate: 0.84, slide: [-1.08, -2.2] });

/** A two-tonne delivery truck: cab over the axle, aluminium box behind. */
const truck = ((): ReturnType<typeof car> => {
  const cab = car({ L: 1.75, W: 1.75, nose: 0.1, tail: 0.02, lean: 0.1, belt: 1.25, sill: 0.45, r: 0.36, axles: [0.12], tyre: 0.2, lampY: 0.78, lampH: 0.2, mirror: [0.75, 1.55], paint: P.white,
    body: [[0.87, 0.36], [0.87, 1.0], [0.82, 1.25], [-0.87, 1.27], [-0.87, 0.4]], cabin: [[0.8, 1.1], [0.52, 2.0], [0.4, 2.08], [-0.8, 2.1], [-0.87, 1.1]], side: [[[0.6, 1.3], [0.4, 1.9], [-0.35, 1.92], [-0.35, 1.28]]], front: [1.28, 1.98], doors: [0.66, -0.42], handles: [-0.25], round: 0.08 }).field.at(2.25, 0, 0);
  /* Flat sheets between two rails: ribs a finger deep leave their light behind on the coarser steps, in triangles. */ const rib = union(...[1.16, 2.9].map(y => box(4.3, 0.035, 1.984, 0.006).at(-0.85, y, 0))), end = -3.075;
  // The doors at the back, in a frame: hinges at their outer edges, two bars to each with a handle, held at the top and the bottom.
  const both = (f: (z: number) => Field[]) => [-1, 1].flatMap(f), leaf = (z: number) => rect(2.02, 0.86, 0.012).extrude(0.4, { axis: "x" }).at(end, 1.98, z * 0.445);
  const doors = both(z => [leaf(z).cut(leaf(z).grow(-0.009)).and(box(0.03, 3, 3).at(end, 1.98, 0))]), panel = both(z => [rect(1.86, 0.7, 0.03).outline(0.012).extrude(0.012, { axis: "x", r: 0.003 }).at(end - 0.002, 1.98, z * 0.445)]);
  const bars = both(z => [0.1, 0.62].flatMap(w => [cylinder(0.014, 2.08, { axis: "y", r: 0.004 }).at(end - 0.036, 1.98, z * w), ...[0.955, 3.005].map(y => box(0.05, 0.06, 0.075, 0.008).at(end - 0.024, y, z * w)), ...[1.3, 1.98, 2.62].map(y => box(0.045, 0.045, 0.05, 0.01).at(end - 0.024, y, z * w))]));
  const handles = both(z => [0.1, 0.62].map(w => box(0.014, 0.036, 0.3, 0.007).at(end - 0.056, w < 0.3 ? 1.42 : 1.55, z * (w + (w < 0.3 ? 0.14 : -0.14))))), hinges = both(z => [1.12, 1.7, 2.3, 2.86].flatMap(y => [box(0.012, 0.07, 0.19, 0.004).at(end - 0.007, y, z * 0.85), cylinder(0.016, 0.1, { axis: "y", r: 0.004 }).at(end - 0.014, y, z * 0.935)]));
  const lamps = both(z => [box(0.07, 0.15, 0.44, 0.012).at(-3.05, 0.76, z * 0.68).paint(P.black), box(0.03, 0.11, 0.17, 0.012).at(-3.085, 0.76, z * 0.785).paint(P.tailLamp), box(0.03, 0.11, 0.1, 0.012).at(-3.085, 0.76, z * 0.635).paint(P.orange), box(0.03, 0.11, 0.09, 0.012).at(-3.085, 0.76, z * 0.53).paint(P.white), box(0.03, 0.035, 0.09, 0.008).at(end - 0.012, 3.045, z * 0.8).paint(P.tailLamp)]);
  const field = union(cab, box(4.45, 2.2, 1.96, 0.02).at(-0.85, 1.98, 0).cut(union(...doors)).paint(P.tintGloss), union(...panel).paint(P.tintGloss), rib.paint(P.stainless), rect(4.47, 2.22, 0.03).outline(0.06).extrude(2.0, { r: 0.01 }).at(-0.85, 1.98, 0)./* Round the doors, not over them. */cut(box(0.5, 2.07, 1.83).at(end, 1.98, 0)).paint(P.stainless), box(5.2, 0.16, 0.7, 0.01).at(-0.6, 0.72, 0).paint(P.iron), ...[-1, 1].flatMap(z => [...fixed(() => [wheel(0.36, 0.22).turn("y", z < 0 ? Math.PI : 0).at(-1.85, 0.36, z * 0.8)]), box(1.5, 0.05, 0.03, 0.008).repeat("y", 0.2, 2).at(-0.35, 0.62, z * 0.92).paint(P.stainless), box(0.5, 0.02, 0.24, 0.006).at(-2.3, 0.72, z * 0.8).paint(P.rubber),
      // Flaps behind the wheels, and small lamps along the lower edge.
      box(0.012, 0.42, 0.28, 0.004).at(-2.5, 0.46, z * 0.8).paint(P.rubber), box(0.05, 0.03, 0.02, 0.006).repeat("x", 1.25, 3).at(-0.85, 0.915, z * 0.99).paint(P.orange)]),
    union(...bars, ...handles, ...hinges).paint(P.stainless), ...lamps, box(0.04, 0.07, 1.86, 0.012).at(-3.08, 0.46, 0).paint(P.iron), ...both(z => [box(0.3, 0.05, 0.05, 0.008).at(-2.94, 0.56, z * 0.42).paint(P.iron)]), box(0.02, 0.03, 1.7, 0.004).at(-3.1, 0.875, 0).paint(P.black));
  return { field, plates: [[2.25 + 0.875 + 0.016, 0.54, 1], [-3.095, 0.72, -1]] };
})();
/** A city bus. */
const bus = ((): ReturnType<typeof car> => {
  const L = 10.4, W = 2.48, H = 2.98, solid = box(L, H - 0.3, W, 0.16).at(0, 0.3 + (H - 0.3) / 2, 0), panes: Field[] = [];
  for (let i = 0; i < 6; i++) panes.push(box(1.28, 0.95, W * 2, 0.05).at(-4.0 + i * 1.38, 1.9, 0));
  const front = box(1, 1.45, W - 0.24, 0.08).at(L / 2, 1.85, 0), back = box(1, 0.75, W - 0.5, 0.08).at(-L / 2, 2.1, 0), door = [box(1.02, 2.0, 0.5, 0.04).at(4.25, 1.4, W / 2), box(1.1, 2.0, 0.5, 0.04).at(-0.1, 1.4, W / 2)], open = union(...panes, front, back, ...door), arches = union(...[2.55, -2.75].map(x => cylinder(0.56, W + 1, { axis: "z", r: 0.02 }).at(x, 0.48, 0)));
  const field = union(solid.cut(open).cut(arches).paint(P.tintGloss), solid.grow(-0.012).and(open).cut(solid.grow(-0.05)).cut(arches).paint(P.carGlass), solid.grow(-0.05).cut(arches).paint(P.black), ...door.map((_, i) => union(...[-0.26, 0.26].map(x => rect(0.5, 1.98, 0.02).outline(0.04).extrude(0.03, { r: 0.006 }).at((i ? -0.1 : 4.25) + x, 1.4, W / 2 - 0.012).paint(P.dark)))),
    solid.grow(0.004).and(box(L + 1, 0.22, W + 1).at(0, 1.18, 0)).cut(solid.grow(-0.03)).cut(arches).cut(union(...door)).paint(P.orange), solid.grow(0.004).and(box(L + 1, 0.05, W + 1).at(0, 1.02, 0)).cut(solid.grow(-0.03)).cut(arches).cut(union(...door)).paint(P.white),
    box(0.06, 0.3, 1.5, 0.01).at(L / 2 - 0.005, 2.72, 0).paint(P.black), box(0.02, 0.2, 1.3).at(L / 2 + 0.03, 2.72, 0).paint(P.lampAmberBright), box(0.9, 0.24, 0.05, 0.01).at(3.1, 2.55, W / 2).paint(P.black), box(3.2, 0.24, 1.7, 0.08).at(-1.2, H + 0.08, 0).paint(P.white), box(0.6, 0.02, 1.2).repeat("x", 0.8, 3).at(-1.2, H + 0.2, 0).paint(P.dark),
    ...[-1, 1].flatMap(z => [box(0.08, 0.2, 0.34, 0.03).at(L / 2 - 0.01, 0.78, z * 0.92).paint(P.headlamp), box(0.05, 0.42, 0.14, 0.02).at(-L / 2 + 0.0, 0.95, z * 1.08).paint(P.tailLamp), ...fixed(() => [2.55, -2.75].map(x => wheel(0.48, 0.27).turn("y", z < 0 ? Math.PI : 0).at(x, 0.48, z * (W / 2 - 0.17)))), tube([[L / 2 - 0.1, 2.6, z * 1.15], [L / 2 + 0.28, 2.5, z * 1.22], [L / 2 + 0.3, 2.2, z * 1.22]], 0.018).paint(P.black), box(0.05, 0.36, 0.2, 0.02).at(L / 2 + 0.3, 2.0, z * 1.22).paint(P.black)]),
    box(0.05, 0.25, W - 0.1, 0.03).at(L / 2 + 0.0, 0.5, 0).paint(P.dark), box(0.012, 0.55, 1.5).repeat("y", 0.1, 1).at(-L / 2 - 0.003, 1.25, 0).paint(P.dark), tube([[-3.6, 1.55, W / 2 + 0.005], [3.5, 1.55, W / 2 + 0.005]], 0.008).paint(P.black),
    // A windscreen divided, and its wipers.
    ...[-1, 1].map(z => tube([[L / 2 + 0.02, 1.16, z * 0.15], [L / 2 + 0.015, 1.3, z * 0.9]], 0.01).paint(P.black)), sphere(0.05).at(L / 2 - 0.02, 1.0, 0).paint(P.stainless), circle(0.18).extrude(0.02, { axis: "x" }).at(L / 2 + 0.004, 1.05, 0).paint(P.white));
  return { field, plates: [[L / 2 + 0.032, 0.52, 1], [-L / 2 - 0.006, 0.62, -1]] };
})();

return { taxi, sedan, kei, van, minivan, truck, bus };
};
type Name = keyof ReturnType<typeof make>;
/** Private cars have white plates, small ones yellow, those for hire green (numbers.ts). */
const PLATE: Record<Name, 0 | 1 | 2> = { taxi: 2, sedan: 0, kei: 1, van: 0, minivan: 0, truck: 2, bus: 2 };
/** Its writing is finer than the cells of the sculpture. */
function films(kind: 0 | 1 | 2, plates: Plates, sides?: (p: Plate) => number) {
  const sheet = [0xeceee9, 0xf0c419, 0x1f6146][kind], p = new Plate(), w = 0.33, h = 0.165;
  const o: [number, number][] = [[-1, -1], [1, -1], [1, 1], [-1, 1]].flatMap(([a, b], i) => [0, 1, 2, 3].map((k): [number, number] => { const t = (i + 2 + k / 3) * Math.PI / 2; return [a * (w / 2 - 0.012) + Math.cos(t) * 0.012, b * (h / 2 - 0.012) + Math.sin(t) * 0.012]; }));
  for (const [x, y, way, z = 0] of plates) {
    const from = p.pos.length / 3;
    /* The writing lies in the sheet and not before it: a hair's breadth is gone a few metres away. */ { const X = w / 2 - 0.004, Y = h / 2 - 0.004, row = KINDS[kind][0], e = 0.0015; p.film([[o, [[-X, -Y], [-X, Y], [X, Y], [X, -Y]]]], 0, sheet); p.rim(o, -0.012, 0, 0x9fa4a6); p.picture(-X, X, -Y, Y, 0, PLATES, [e, 1 - (row + 1) / 8 + e, 0.25 - e, 1 - row / 8 - e]); }
    for (const [bx, by] of [[-0.105, 0.058], [0.105, 0.058]]) p.film([[Array.from({ length: 8 }, (_, i): [number, number] => [bx + Math.cos(i * 0.785) * 0.007, by + Math.sin(i * 0.785) * 0.007])]], 0.002, 0xb4b8ba);
    // Across the plate, up, out of it: along the car.
    for (let i = from * 3; i < p.pos.length; i += 3) { const [a, b, c] = p.pos.slice(i, i + 3), [n, m, l] = p.nor.slice(i, i + 3); p.pos.splice(i, 3, x + c * way, y + b, z - a * way); p.nor.splice(i, 3, l * way, m, -n * way); }
  }
  // What is written along both sides: first drawn as one reads it, then set against the one and turned to the other.
  if (sides) for (const e of [1, -1]) { const from = p.pos.length, z = sides(p); for (let i = from; i < p.pos.length; i += 3) { const [a, b, c] = p.pos.slice(i, i + 3), [n, m, l] = p.nor.slice(i, i + 3); p.pos.splice(i, 3, a * e, b, (z + c) * e); p.nor.splice(i, 3, n * e, m, l * e); } /* The middle of the box is not that of the car: what was written about it moves with it. */ for (let i = from; i < p.pos.length; i += 3) p.pos[i] += -0.85; }
  return p.mesh();
}
/** The box of a delivery truck: its sheets meet every half metre under a strip, riveted, and say whose it is. */
const FIRM = (p: Plate): number => {
  const bar = (x0: number, x1: number, y0: number, y1: number): [number, number][][] => [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]], dot = (x: number, y: number, r: number): [number, number][][] => [Array.from({ length: 6 }, (_, i): [number, number] => [x + Math.cos(i * 1.047) * r, y + Math.sin(i * 1.047) * r])];
  for (let k = -3; k <= 3; k++) { const x = k * 0.61 + (k === 0 ? 0.0 : 0); p.film([bar(x - 0.017, x + 0.017, 1.19, 2.87)], 0, 0xd4d7d8); p.film([bar(x + 0.017, x + 0.0205, 1.19, 2.87)], 0.0004, 0x6f7477); p.film(Array.from({ length: 15 }, (_, i) => dot(x, 1.24 + i * 0.113, 0.0055)), 0.001, 0x9a9fa2); }
  p.picture(-STRIPE.wide / 2, STRIPE.wide / 2, 1.98 - STRIPE.high / 2, 1.98 + STRIPE.high / 2, 0.003, FIRMS, [0, 1 - 1 / STRIPE.count + 0.002, 1, 1 - 0.002], true); p.film(words("最大積載量 2000kg", 1.6, 1.23, 0.05, 0.7, 3), 0.003, 0x35383a);
  return 0.9812;
};
const pieces = (prefix: string) => Object.fromEntries((Object.entries(make()) as [Name, ReturnType<typeof car>][]).map(([n, { field, plates }]) => [prefix + n, { field, films: () => films(PLATE[n], plates, n === "truck" ? FIRM : undefined), smooth: true, uv: true, cell: n === "bus" ? 0.02 : n === "truck" ? 0.016 : 0.009 } satisfies Piece]));
export const cars: Record<string, Piece> = pieces("car.");
/** Those that others have modelled, where their files are. */
const others = Object.keys(AUTOS).filter(has), dressed = async (n: string) => { const { body } = await auto(n); return joined(body, films(AUTOS[n].plate, body.plates)); };
for (const n of others) cars[`car.${n}`] = { smooth: true, load: async () => {
  const { wheel, at } = await auto(n); let m = await dressed(n); for (const x of at.x) for (const s of [1, -1]) { const p = new Float32Array(wheel.position.length), q = new Float32Array(p.length); for (let i = 0; i < p.length; i += 3) { p.set([wheel.position[i] * s + x, wheel.position[i + 1] + at.r, (wheel.position[i + 2] + at.z) * s], i); q.set([wheel.normal![i] * s, wheel.normal![i + 1], wheel.normal![i + 2] * s], i); } m = joined(m, { ...wheel, position: p, normal: q }); } return m; } };
whole = false;
/** The same without wheels, and a wheel of each, its outside towards +z. */
export const bodies: Record<string, Piece> = pieces("body."); for (const n of others) bodies[`body.${n}`] = { smooth: true, load: () => dressed(n) };
/** Front and back axle, the middle of a wheel from that of the car, its radius and width. */
export const WHEELS: Record<Name, { x: [number, number]; z: number; r: number; w: number }> = {
  taxi: { x: [1.36, -1.39], z: 0.7325, r: 0.305, w: 0.19 }, sedan: { x: [1.4, -1.33], z: 0.775, r: 0.325, w: 0.19 }, kei: { x: [1.22, -1.24], z: 0.64, r: 0.28, w: 0.155 }, van: { x: [1.2, -1.37], z: 0.7325, r: 0.33, w: 0.19 },
  minivan: { x: [1.52, -1.48], z: 0.795, r: 0.35, w: 0.22 }, truck: { x: [2.37, -1.85], z: 0.78, r: 0.36, w: 0.22 }, bus: { x: [2.55, -2.75], z: 1.07, r: 0.48, w: 0.27 },
};
export const wheels: Record<string, Piece> = Object.fromEntries(Object.entries(WHEELS).map(([n, { r, w }]) => [`wheel.${n}`, { field: wheel(r, w), smooth: true, cell: 0.007 } satisfies Piece]));
for (const n of others) wheels[`wheel.${n}`] = { smooth: true, load: async () => (await auto(n)).wheel };
/** The same of a car of the others, `body.fit`: for whoever has just made it, since that takes seconds. */
export const axles = async (body: string) => { const n = others.find(n => `body.${n}` === body); return n && (await auto(n)).at; };
/** The lamp on the roof of a cab. */
wheels["cab.lamp"] = { field: union(box(0.15, 0.13, 0.36, 0.045).at(0, 0.075, 0).paint(P.cabLamp), box(0.2, 0.02, 0.44, 0.008).at(0, 0.01, 0).paint(P.black)), smooth: true, cell: 0.005 };
void (0 as unknown as Vec3);
// The same lamp on cabs that stand.
cars["car.lamp"] = wheels["cab.lamp"];
