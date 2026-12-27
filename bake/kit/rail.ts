// What lies along a railway. A sleeper's x goes across the track and its top is at the foot of the rails.
import { box, cylinder, fractal, polygon, rounded, tube, union } from "@threert/sculpt";
import { P } from "../mats.ts";
import type { Piece } from "./index.ts";

const GAUGE = 1.067 / 2 + 0.0325;
/** Concrete, thinner in its middle, with a plate and two spring clips at each rail. */
const sleeper = union(
  polygon([[-1, 0.0], [-0.3, 0.0], [-0.22, -0.02], [0.22, -0.02], [0.3, 0.0], [1, 0.0], [1.0, -0.17], [-1.0, -0.17]]).extrude(0.24, { r: 0.014 }).displace((x, y, z) => 0.0015 * fractal(x * 30, y * 30, z * 30), 0.0015).at(0, -0.008, 0).paint(P.tintConcrete),
  ...[-1, 1].flatMap(s => [box(0.17, 0.012, 0.19, 0.003).at(s * GAUGE, -0.003, 0).paint(P.rubber), ...[-1, 1].flatMap(e => [box(0.05, 0.03, 0.09, 0.006).at(s * GAUGE + e * 0.1, 0.012, 0).paint(P.iron), tube(rounded([[s * GAUGE + e * 0.105, 0.02, -0.05], [s * GAUGE + e * 0.055, 0.036, -0.04], [s * GAUGE + e * 0.052, 0.034, 0.04], [s * GAUGE + e * 0.105, 0.02, 0.05]], 0.02), 0.0085).paint(P.steel), cylinder(0.014, 0.05, { r: 0.003 }).at(s * GAUGE + e * 0.108, 0.03, 0).paint(P.steel)])]));
/** One lid of a cable trough: x along it. */
const lid = union(box(0.326, 0.05, 0.492, 0.008).cut(box(0.09, 0.03, 0.04, 0.008).at(0, 0.02, 0.24)).cut(box(0.09, 0.03, 0.04, 0.008).at(0, 0.02, -0.24)).displace((x, y, z) => 0.0012 * fractal(x * 26, y * 26, z * 26), 0.0012).paint(P.tintConcrete));
/** Three metres of fence of upright bars, x along it. */
const fence = union(...[-1.5, 0].map(x => box(0.05, 1.25, 0.05, 0.004).at(x, 0.6, 0).paint(P.galvanised)), ...[0.16, 1.08].map(y => box(3, 0.032, 0.026, 0.004).at(0, y, 0).paint(P.galvanised)), ...Array.from({ length: 25 }, (_, i) => cylinder(0.0065, 1.12).at(-1.44 + i * 0.12, 0.62, 0).paint(P.galvanised)));
/** A string of porcelain, hanging. */
const insulator = union(...Array.from({ length: 4 }, (_, i) => cylinder(0.062, 0.018, { r: 0.007 }).at(0, -0.03 - i * 0.05, 0).paint(P.porcelain)), cylinder(0.024, 0.26, { r: 0.006 }).at(0, -0.1, 0).paint(P.porcelain), cylinder(0.02, 0.05, { r: 0.004 }).at(0, -0.24, 0).paint(P.steel));
/** Mouth of a drain in a wall, with the streak under it left to the wall. */
const drain = union(cylinder(0.055, 0.1, { axis: "z", r: 0.004 }).cut(cylinder(0.045, 0.2, { axis: "z" })).at(0, 0, 0.03).paint(P.grey), cylinder(0.045, 0.02, { axis: "z" }).at(0, 0, 0.0).paint(P.black));
export const rail: Record<string, Piece> = { "rail.sleeper": { field: sleeper, cell: 0.005 }, "rail.lid": { field: lid, cell: 0.005 }, "rail.fence": { field: fence, cell: 0.0045 }, "rail.insulator": { field: insulator, cell: 0.004 }, "rail.drain": { field: drain, cell: 0.004 } };
