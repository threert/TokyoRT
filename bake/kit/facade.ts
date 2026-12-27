// Parts that hang on walls. x runs along the wall, y up, z out of it; the origin is at the bottom, in the wall's face.
import { box, circle, cylinder, polygon, rect, rounded, sphere, torus, tube, union, type Field, type Vec3 } from "@threert/sculpt";
import { P } from "../mats.ts";
import type { Piece } from "./index.ts";

/** A frame: the outline of a rectangle, `t` wide and `d` deep, standing on y = 0, its front at z = 0. */
const frame = (w: number, h: number, t: number, d: number, r = 0.002) => rect(w, h, 0.001).outline(t).extrude(d, { r }).at(0, h / 2, -d / 2);
/** An outline of (z, y) points, run along x. */
const profile = (points: [number, number][], length: number) => polygon(points).extrude(length).turn("y", -Math.PI / 2);
const pane = (w: number, h: number, z: number, mat = P.glass) => box(w, h, 0.006).at(0, h / 2, z).paint(mat);
const screw = (r = 0.004) => sphere(r).scale(1).at(0, 0, 0);

/** Aluminium sliding window: two sashes on two tracks, the drip sill below. */
function sliding(w: number, h: number, door = false): Field {
  const t = 0.034, d = 0.075, sw = w / 2 + 0.012, sh = h - t * 2 + 0.008, s = 0.036, foot = door ? 0.07 : 0.045;
  const sash = (x: number, z: number) => union(
    rect(sw, sh, 0.001).outline(s).extrude(0.026, { r: 0.002 }).union(box(sw - 0.01, foot, 0.026, 0.002).at(0, -sh / 2 + foot / 2, 0)).paint(P.frame),
    rect(sw - s * 2 + 0.012, sh - s * 2 + 0.012).outline(0.012).extrude(0.012).paint(P.gasket),
    box(sw - s * 2 + 0.004, sh - s * 2 + 0.004, 0.006).paint(P.glass),
  ).at(x, h / 2, z);
  const parts: Field[] = [
    frame(w, h, t, d).cut(box(w - 0.02, 0.014, 0.008).at(0, t, -0.02)).cut(box(w - 0.02, 0.014, 0.008).at(0, t, -0.05)).paint(P.frame),
    sash(-w / 4 + 0.006, -0.02), sash(w / 4 - 0.006, -0.05),
    // drip sill
    profile([[-0.03, 0], [0.035, -0.008], [0.036, -0.022], [0.031, -0.022], [0.03, -0.012], [-0.03, -0.004]], w + 0.05).paint(P.frame),
    // finger pulls and the crescent lock
    box(0.012, 0.12, 0.006, 0.003).at(-w / 2 + t + 0.02, h * 0.45, -0.005).paint(P.gasket),
    box(0.02, 0.05, 0.012, 0.004).at(0, h * 0.5, -0.004).paint(P.frame),
  ];
  return union(parts);
}
/** One fixed pane, with a small awning light at the bottom if `vent`. */
function fixed(w: number, h: number, vent = 0): Field {
  const t = 0.045, parts: Field[] = [frame(w, h, t, 0.08).paint(P.frame)];
  const light = (y: number, hh: number, z: number) => [rect(w - t * 2 + 0.004, hh, 0).outline(0.012).extrude(0.02).at(0, y + hh / 2, z).paint(P.gasket), pane(w - t * 2, hh - 0.01, z - 0.003).at(0, y + 0.005, 0)];
  if (vent) parts.push(box(w - t, 0.05, 0.07, 0.002).at(0, vent, -0.037).paint(P.frame), ...light(t, vent - t - 0.02, -0.022), rect(w - t * 2, vent - t - 0.02, 0.001).outline(0.03).extrude(0.022, { r: 0.002 }).at(0, t + (vent - t - 0.02) / 2, -0.012).paint(P.frame), box(0.09, 0.016, 0.02, 0.004).at(0, t + 0.03, 0.004).paint(P.frame));
  parts.push(...light(vent ? vent + 0.02 : t, h - t - (vent ? vent + 0.02 : t), -0.03));
  parts.push(box(w + 0.04, 0.012, 0.06, 0.002).at(0, -0.004, 0.01).paint(P.frame));
  return union(parts);
}
/** A bay of a ribbon window: half a mullion at each side. */
const ribbon = (w: number, h: number) => union(
  box(w, 0.05, 0.09, 0.002).at(0, 0.025, -0.045).paint(P.frame), box(w, 0.05, 0.09, 0.002).at(0, h - 0.025, -0.045).paint(P.frame),
  box(0.03, h, 0.11, 0.002).at(-w / 2 + 0.015, h / 2, -0.04).paint(P.frame), box(0.03, h, 0.11, 0.002).at(w / 2 - 0.015, h / 2, -0.04).paint(P.frame),
  rect(w - 0.056, h - 0.096).outline(0.01).extrude(0.014).at(0, h / 2, -0.04).paint(P.gasket), pane(w - 0.06, h - 0.1, -0.046).at(0, 0.05, 0),
  box(w - 0.06, 0.035, 0.05, 0.002).at(0, h * 0.28, -0.05).paint(P.frame),
);
/** A bay of a curtain wall one storey high: vision glass over a spandrel, the mullion's fin standing proud. */
const curtain = (w: number, h: number, fin: number) => union(
  box(0.055, h, 0.05 + fin, 0.003).at(-w / 2 + 0.0275, h / 2, (fin - 0.05) / 2).cut(box(0.006, h, 0.02).at(-w / 2 + 0.0275, h / 2, fin)).paint(P.frame), box(0.028, h, 0.05, 0.002).at(w / 2 - 0.014, h / 2, -0.025).paint(P.frame),
  box(w, 0.055, 0.07, 0.002).at(0, 0.0275, -0.02).paint(P.frame), box(w, 0.055, 0.07, 0.002).at(0, 0.98, -0.02).paint(P.frame),
  box(w - 0.08, 0.89, 0.02).at(0, 0.51, -0.032).paint(P.tintGloss),
  rect(w - 0.08, h - 1.0).outline(0.01).extrude(0.012).at(0, (h + 1.0) / 2, -0.03).paint(P.gasket), box(w - 0.084, h - 1.004, 0.006).at(0, (h + 1.0) / 2, -0.036).paint(P.glassHigh),
);
const casement = (w: number, h: number) => union(frame(w, h, 0.04, 0.08).paint(P.frame), rect(w - 0.07, h - 0.07, 0.002).outline(0.042).extrude(0.03, { r: 0.003 }).at(0, h / 2, -0.01).paint(P.frame), rect(w - 0.15, h - 0.15).outline(0.01).extrude(0.012).at(0, h / 2, -0.012).paint(P.gasket), pane(w - 0.15, h - 0.15, -0.02).at(0, 0.075, 0), box(w + 0.04, 0.012, 0.07, 0.002).at(0, -0.004, 0.012).paint(P.frame), box(0.018, 0.1, 0.018, 0.006).at(w / 2 - 0.05, h * 0.45, 0.012).paint(P.frame));
/** Glass louvres, for bathrooms. */
const jalousie = (w: number, h: number) => union(frame(w, h, 0.035, 0.08).paint(P.frame), ...[-1, 1].map(s => box(0.02, h - 0.06, 0.04, 0.002).at(s * (w / 2 - 0.042), h / 2, -0.03).paint(P.frame)), box(w - 0.09, 0.088, 0.006, 0.001).turn("x", -0.5).repeat("y", 0.075, Math.round((h - 0.1) / 0.075)).at(0, h / 2, -0.025).paint(P.frosted), box(w - 0.06, h - 0.06, 0.004).at(0, h / 2, -0.065).paint(P.glass), box(w + 0.04, 0.012, 0.06, 0.002).at(0, -0.004, 0.012).paint(P.frame));
/** Security bars before a window. */
const grille = (w: number, h: number) => union(...[0.06, h / 2, h - 0.06].map(y => box(w, 0.022, 0.012, 0.002).at(0, y, 0.075).paint(P.frame)), cylinder(0.0065, h - 0.02).repeat("x", 0.1, Math.floor(w / 0.1)).at(0, h / 2, 0.075).paint(P.frame), ...[-1, 1].flatMap(s => [0.06, h - 0.06].map(y => box(0.02, 0.03, 0.08, 0.003).at(s * (w / 2 - 0.03), y, 0.04).paint(P.frame))));

const steelDoor = (glass = false) => union(
  rect(0.94, 2.12, 0.002).outline(0.05).extrude(0.12, { r: 0.003 }).at(0, 1.06, -0.05).paint(P.tint),
  box(0.84, 2.04, 0.04, 0.003).at(0, 1.03, -0.03).cut(rect(0.62, 0.72, 0.01).outline(0.012).extrude(0.01).at(0, 1.5, -0.008)).cut(rect(0.62, 0.62, 0.01).outline(0.012).extrude(0.01).at(0, 0.6, -0.008)).cut(glass ? box(0.5, 0.6, 0.1).at(0, 1.5, 0) : box(0.001, 0.001, 0.001).at(9, 9, 9)).paint(P.tint),
  ...(glass ? [box(0.52, 0.62, 0.008).at(0, 1.5, -0.03).paint(P.frosted)] : [cylinder(0.009, 0.01, { axis: "z", r: 0.002 }).at(0, 1.5, -0.006).paint(P.stainless)]),
  // lever handle, cylinder locks, post flap, closer, hinges
  box(0.05, 0.19, 0.008, 0.003).at(0.35, 1.02, -0.006).paint(P.stainless), cylinder(0.011, 0.05, { axis: "z", r: 0.002 }).at(0.35, 1.03, 0.015).paint(P.stainless), box(0.12, 0.018, 0.014, 0.006).at(0.3, 1.03, 0.04).paint(P.stainless), cylinder(0.014, 0.014, { axis: "z", r: 0.002 }).at(0.35, 0.96, 0).paint(P.stainless), cylinder(0.014, 0.014, { axis: "z", r: 0.002 }).at(0.35, 1.2, -0.004).paint(P.stainless),
  box(0.26, 0.045, 0.012, 0.004).at(0, 0.98, -0.005).paint(P.stainless), box(0.22, 0.05, 0.05, 0.006).at(-0.25, 2.0, 0.015).paint(P.steel), box(0.24, 0.018, 0.012, 0.003).at(-0.15, 2.05, 0.04).paint(P.steel),
  ...[0.3, 1.05, 1.8].map(y => cylinder(0.008, 0.1, { r: 0.002 }).at(-0.42, y, 0).paint(P.stainless)), box(0.94, 0.02, 0.14, 0.003).at(0, 0.0, -0.02).paint(P.stainless),
);
/** Glass doors that slide open by themselves, with a light above. */
const autoDoor = union(
  rect(2.0, 2.7, 0.002).outline(0.05).extrude(0.1, { r: 0.002 }).at(0, 1.35, -0.05).paint(P.frame), box(1.92, 0.16, 0.13, 0.004).at(0, 2.2, -0.04).paint(P.frame), box(0.12, 0.05, 0.05, 0.008).at(0, 2.2, 0.045).paint(P.black),
  ...[-1, 1].flatMap(s => [rect(0.95, 2.08, 0.002).outline(0.035).extrude(0.035, { r: 0.002 }).at(s * 0.475, 1.07, -0.035).paint(P.frame), box(0.11, 0.05, 0.004, 0.002).at(s * 0.3, 1.25, -0.027).paint(P.red)]),
  box(1.94, 0.012, 0.2, 0.003).at(0, 0.002, 0).paint(P.stainless),
);
/** A bay of shop front: a low plinth, one big pane. */
const shopfront = (w: number) => union(
  box(w, 0.24, 0.12, 0.006).at(0, 0.12, -0.05).paint(P.stone), rect(w, 2.46, 0.002).outline(0.045).extrude(0.09, { r: 0.002 }).at(0, 0.24 + 1.23, -0.05).paint(P.frame), rect(w - 0.086, 2.376).outline(0.01).extrude(0.014).at(0, 1.47, -0.038).paint(P.gasket),
);
/** Rolled-down shutter: interlocking slats between guides, the box above, the hand slot. */
const shutter = (w: number, h: number) => {
  const slat = 0.075, n = Math.floor((h - 0.1) / slat);
  return union(
    profile([[-0.004, 0], [0.006, 0.006], [0.014, 0.022], [0.014, 0.05], [0.006, 0.068], [0.004, 0.0755], [-0.004, 0.0755]], w - 0.06).at(0, -slat / 2, 0).repeat("y", slat, n).at(0, 0.1 + n * slat / 2, -0.03).paint(P.tint),
    box(w - 0.06, 0.1, 0.03, 0.004).at(0, 0.05, -0.028).cut(box(0.16, 0.035, 0.03, 0.008).at(0, 0.055, -0.006)).paint(P.tint), box(0.1, 0.03, 0.012, 0.004).at(w * 0.3, 0.05, -0.012).paint(P.stainless),
    ...[-1, 1].map(s => box(0.05, h, 0.08, 0.004).at(s * (w / 2 - 0.025), h / 2, -0.025).cut(box(0.03, h, 0.03).at(s * (w / 2 - 0.05), h / 2, -0.028)).paint(P.galvanised)),
    box(w + 0.04, 0.34, 0.3, 0.008).at(0, h + 0.17, 0.0).cut(box(w, 0.012, 0.01).at(0, h + 0.05, 0.15)).paint(P.tint),
  );
};

/** Outdoor unit of an air conditioner: the fan behind its guard, louvres on the side, feet, valves and pipes. */
const acUnit = (w = 0.78, h = 0.56) => {
  const d = 0.29, r = Math.min(h * 0.42, 0.23), fx = -w * 0.14;
  const rings = Array.from({ length: 7 }, (_, i) => torus(r * (0.2 + i * 0.125), 0.0028, "z").at(fx, h / 2, d + 0.012 - i * i * 0.0004));
  return union(
    box(w, h - 0.03, d, 0.018).at(0, h / 2 + 0.015, d / 2).cut(cylinder(r + 0.006, 0.12, { axis: "z", r: 0.004 }).at(fx, h / 2, d), 0.008)
      .cut(box(0.012, 0.1, 0.006, 0.002).repeat("y", 0.0, 1).at(w * 0.4, h * 0.2, d)).cut(box(0.004, h - 0.06, 0.006).at(w * 0.31, h / 2, d)).paint(P.cream),
    // guard
    ...rings.map(f => f.paint(P.cream)), box(r * 2, 0.005, 0.006, 0.002).at(fx, h / 2, d + 0.008).turn("z", 0).paint(P.cream), ...[0, 1, 2, 3].map(i => box(r * 2, 0.007, 0.006, 0.002).turn("z", i * Math.PI / 4).at(fx, h / 2, d + 0.007).paint(P.cream)), cylinder(0.05, 0.008, { axis: "z", r: 0.003 }).at(fx, h / 2, d + 0.013).paint(P.cream),
    // fan and the dark inside
    cylinder(r, 0.004, { axis: "z" }).at(fx, h / 2, d - 0.055).paint(P.black), cylinder(0.045, 0.05, { axis: "z", r: 0.01 }).at(fx, h / 2, d - 0.03).paint(P.dark), box(r * 0.95, 0.12, 0.006, 0.002).turn("x", 0.5).at(r * 0.5, 0, 0).around("z", 3).at(fx, h / 2, d - 0.028).paint(P.dark),
    // side cover with pipes and valves
    box(0.03, 0.17, 0.13, 0.008).at(w / 2 + 0.012, 0.16, d * 0.4).paint(P.cream), tube(rounded([[w / 2 + 0.03, 0.12, d * 0.35], [w / 2 + 0.09, 0.12, d * 0.35], [w / 2 + 0.09, 0.12, 0.02], [w / 2 + 0.09, h + 0.12, 0.02]], 0.05), 0.018).paint(P.white), tube(rounded([[w / 2 + 0.03, 0.19, d * 0.42], [w / 2 + 0.07, 0.19, d * 0.42], [w / 2 + 0.07, 0.19, 0.03], [w / 2 + 0.07, h + 0.12, 0.03]], 0.04), 0.012).paint(P.white),
    // feet on rubber blocks, the maker's plate
    ...[-1, 1].map(s => box(0.07, 0.03, d + 0.06, 0.006).at(s * w * 0.32, 0.045, d / 2).paint(P.galvanised)), ...[-1, 1].map(s => box(0.12, 0.035, d + 0.1, 0.006).at(s * w * 0.32, 0.016, d / 2).paint(P.rubber)), box(0.09, 0.022, 0.003, 0.001).at(w * 0.4, h * 0.82, d + 0.001).paint(P.grey), box(0.07, 0.09, 0.002).at(w * 0.41, h * 0.45, d + 0.001).paint(P.white),
  ).cut(box(0.005, 0.02, d * 0.75).repeat("y", 0.028, Math.floor((h - 0.16) / 0.028)).at(-w / 2, h / 2 + 0.02, d / 2)).at(0, 0, 0.09);
};
/** The angle-iron bracket that carries one on a wall. */
const acBracket = union(...[-1, 1].flatMap(s => [polygon([[0, 0], [0.42, 0], [0.42, -0.04], [0.04, -0.36], [0, -0.36]], [[0.035, -0.035], [0.33, -0.035], [0.035, -0.3]]).extrude(0.035).turn("y", -Math.PI / 2).at(s * 0.26, -0.005, 0).paint(P.galvanised), ...[-0.05, -0.3].map(y => cylinder(0.009, 0.02, { axis: "z", r: 0.003 }).at(s * 0.26, y, 0.012).paint(P.steel))]), box(0.62, 0.035, 0.035, 0.002).at(0, -0.022, 0.12).paint(P.galvanised), box(0.62, 0.035, 0.035, 0.002).at(0, -0.022, 0.38).paint(P.galvanised), acUnit().at(0, 0, 0));

/** Round stainless hood over a ventilation pipe. */
const hood = (r: number) => union(cylinder(r + 0.02, 0.012, { axis: "z", r: 0.004 }).at(0, 0, 0.006).paint(P.stainless), sphere(r + 0.012).shell(0.006).cut(box(1, 1, 1).at(0, -0.5 - r * 0.25, 0.5)).cut(box(1, 1, 1).at(0, 0, -0.5)).at(0, 0, 0.004).paint(P.stainless), cylinder(r - 0.004, 0.05, { axis: "z" }).at(0, 0, 0.0).paint(P.black), box(r * 2, 0.004, 0.02).repeat("y", 0.016, Math.floor(r * 2 / 0.016)).and(cylinder(r, 0.1, { axis: "z" })).at(0, 0, 0.03).paint(P.stainless));
/** Kitchen extractor's square cover. */
const rangeHood = union(box(0.34, 0.34, 0.012, 0.003).at(0, 0.17, 0.006).paint(P.stainless), polygon([[0, 0.02], [0.16, 0.02], [0.16, 0.1], [0, 0.32]]).extrude(0.3, { r: 0.004 }).turn("y", -Math.PI / 2).at(0, 0, 0).shell(0.006).cut(box(0.28, 0.03, 0.13).at(0, 0.02, 0.09)).paint(P.stainless), box(0.28, 0.004, 0.03).turn("x", 0.7).repeat("z", 0.022, 6).at(0, 0.03, 0.085).paint(P.stainless));

/** Rain pipe, one storey: sleeve and two brackets. */
const downpipe = union(cylinder(0.038, 3).at(0, 1.5, 0.075).paint(P.tint), cylinder(0.045, 0.09, { r: 0.004 }).at(0, 2.94, 0.075).paint(P.tint), ...[0.7, 2.2].flatMap(y => [torus(0.042, 0.005).scale(1).at(0, y, 0.075).paint(P.galvanised), cylinder(0.044, 0.022).at(0, y, 0.075).paint(P.galvanised), box(0.03, 0.022, 0.05, 0.003).at(0, y, 0.025).paint(P.galvanised), box(0.016, 0.03, 0.03, 0.003).at(0.05, y, 0.075).paint(P.galvanised)]));
/** Slim duct over refrigerant pipes, one storey. */
const slimDuct = union(polygon([[-0.038, 0], [0.038, 0], [0.036, 0.05], [0.028, 0.062], [-0.028, 0.062], [-0.036, 0.05]]).extrude(3).turn("x", Math.PI / 2).at(0, 1.5, 0).paint(P.tint), box(0.086, 0.09, 0.07, 0.008).at(0, 2.95, 0.034).paint(P.tint), box(0.086, 0.09, 0.07, 0.008).at(0, 1.4, 0.034).paint(P.tint));
/** Conduits, clipped side by side, with a pull box. */
const conduits = union(...[-0.055, -0.015, 0.03].map((x, i) => cylinder([0.013, 0.013, 0.02][i], 3).at(x, 1.5, 0.03).paint(P.galvanised)), box(0.17, 0.02, 0.006).repeat("y", 1, 3).at(-0.01, 1.5, 0.012).paint(P.galvanised), box(0.2, 0.24, 0.1, 0.004).at(-0.01, 1.25, 0.05).cut(box(0.18, 0.004, 0.01).at(-0.01, 1.35, 0.1)).paint(P.grey), ...[-1, 1].flatMap(a => [-1, 1].map(b => screw().at(-0.01 + a * 0.085, 1.25 + b * 0.105, 0.1).paint(P.steel))));
/** Riveted exhaust duct up the back of a kitchen, one storey. */
const duct = union(box(0.42, 3, 0.36, 0.004).displace((x, y) => 0.004 * Math.max(0, 1 - Math.abs(Math.abs(x) - Math.abs(((y + 90) % 1) - 0.5) * 0.4) / 0.02), 0.004).at(0, 1.5, 0.24).paint(P.galvanised), rect(0.48, 0.42, 0.002).extrude(0.05, { r: 0.003 }).turn("x", Math.PI / 2).repeat("y", 1, 3).at(0, 1.52, 0.24).paint(P.galvanised), ...[0.4, 2.3].flatMap(y => [box(0.6, 0.04, 0.04, 0.002).at(0, y, 0.46).paint(P.steel), ...[-1, 1].map(s => box(0.04, 0.04, 0.46, 0.002).at(s * 0.27, y, 0.23).paint(P.steel))]));

/** Gas meter on its pipes. */
const gasMeter = union(box(0.21, 0.24, 0.13, 0.018).at(0, 0.4, 0.13).cut(box(0.17, 0.07, 0.02, 0.006).at(0, 0.45, 0.2)).paint(P.cream), box(0.16, 0.06, 0.01, 0.002).at(0, 0.45, 0.185).paint(P.black), box(0.19, 0.012, 0.006).at(0, 0.36, 0.197).paint(P.grey), tube(rounded([[-0.07, 0, 0.1], [-0.07, 0.7, 0.1], [-0.07, 0.72, 0.1], [-0.07, 0.6, 0.13], [-0.07, 0.52, 0.13]], 0.04), 0.015).paint(P.cream), tube(rounded([[0.07, 0.52, 0.13], [0.07, 0.66, 0.13], [0.16, 0.66, 0.1], [0.16, 1.3, 0.06], [0.16, 1.3, 0]], 0.04), 0.015).paint(P.cream), cylinder(0.024, 0.04, { r: 0.004 }).at(-0.07, 0.54, 0.13).paint(P.iron), cylinder(0.024, 0.04, { r: 0.004 }).at(0.07, 0.54, 0.13).paint(P.iron), box(0.07, 0.016, 0.02, 0.004).at(-0.07, 0.2, 0.13).paint(P.yellow), cylinder(0.022, 0.05, { r: 0.004 }).at(-0.07, 0.2, 0.1).paint(P.iron));
/** Electricity meters under a clear cover. */
const powerMeter = union(box(0.19, 0.3, 0.07, 0.01).at(0, 0.15, 0.035).paint(P.grey), box(0.16, 0.17, 0.05, 0.02).at(0, 0.18, 0.085).paint(P.cream), box(0.1, 0.035, 0.004).at(0, 0.21, 0.111).paint(P.black), box(0.1, 0.03, 0.004).at(0, 0.14, 0.111).paint(P.white), tube([[0, 0, 0.035], [0, -0.35, 0.035]], 0.013).paint(P.grey), tube([[0.05, 0.3, 0.035], [0.05, 0.75, 0.035]], 0.013).paint(P.grey));
/** Instant water heater with its flue and pipes. */
const waterHeater = union(box(0.47, 0.6, 0.22, 0.012).at(0, 0.5, 0.12).cut(box(0.35, 0.004, 0.01).repeat("y", 0.014, 10).at(0, 0.27, 0.23)).cut(box(0.45, 0.003, 0.004).at(0, 0.66, 0.23)).paint(P.cream), box(0.15, 0.07, 0.05, 0.008).at(0.05, 0.72, 0.24).cut(box(0.13, 0.05, 0.03).at(0.05, 0.72, 0.265)).paint(P.stainless), box(0.13, 0.05, 0.004).at(0.05, 0.72, 0.244).paint(P.black), ...[[-0.16, 0.012, P.copper], [-0.08, 0.012, P.white], [0.0, 0.017, P.white], [0.12, 0.015, P.cream]].map(([x, r, p]) => tube(rounded([[x, 0.2, 0.12], [x, 0.02, 0.12], [x, 0.0, 0.0]], 0.05), r).paint(p)), box(0.12, 0.03, 0.002).at(-0.14, 0.76, 0.231).paint(P.grey));
const mailboxes = union(box(0.92, 0.86, 0.28, 0.004).at(0, 0.43, 0.14).paint(P.stainless), ...Array.from({ length: 12 }, (_, i) => { const x = (i % 3 - 1) * 0.3, y = 0.115 + Math.floor(i / 3) * 0.21; return union(box(0.288, 0.198, 0.012, 0.003).at(x, y, 0.283).cut(box(0.23, 0.026, 0.05, 0.004).at(x, y + 0.055, 0.29)).paint(P.stainless), cylinder(0.014, 0.018, { axis: "z", r: 0.003 }).at(x + 0.1, y - 0.04, 0.296).paint(P.steel), box(0.05, 0.02, 0.002).at(x - 0.08, y - 0.04, 0.2895).paint(P.white)); }));
const intercom = union(box(0.1, 0.17, 0.02, 0.006).at(0, 0, 0.01).paint(P.stainless), cylinder(0.012, 0.012, { axis: "z", r: 0.003 }).at(0, -0.045, 0.02).paint(P.white), box(0.05, 0.003, 0.01).repeat("y", 0.008, 5).at(0, 0.02, 0.018).paint(P.black), sphere(0.012).at(0, 0.06, 0.016).paint(P.black));

/** Balcony railings, a bay of 1.8 m. */
const railBars = union(box(1.8, 0.035, 0.05, 0.008).at(0, 1.1, 0).paint(P.frame), box(1.8, 0.03, 0.03, 0.003).at(0, 0.08, 0).paint(P.frame), box(0.012, 1.0, 0.022, 0.003).repeat("x", 0.12, 15).at(0, 0.59, 0).paint(P.frame), box(0.04, 1.1, 0.04, 0.003).at(-0.88, 0.55, 0).paint(P.frame));
const railPanel = union(box(1.8, 0.04, 0.06, 0.01).at(0, 1.1, 0).paint(P.frame), box(1.8, 0.035, 0.03, 0.003).at(0, 0.1, 0).paint(P.frame), box(0.04, 1.1, 0.04, 0.003).at(-0.88, 0.55, 0).paint(P.frame), box(0.02, 0.93, 0.03, 0.002).at(0, 0.6, 0).paint(P.frame), box(1.74, 0.92, 0.008).at(0, 0.6, 0.006).paint(P.frosted));
/** The panel between two flats' balconies, meant to be broken through. */
const partition = union(rect(0.95, 1.85, 0.002).outline(0.03).extrude(0.035, { r: 0.002 }).at(0, 1.0, 0).paint(P.frame), box(0.9, 1.8, 0.006).at(0, 1.0, 0).paint(P.white), box(0.26, 0.12, 0.002).at(0, 1.2, 0.004).paint(P.red), box(0.26, 0.12, 0.002).at(0, 1.2, -0.004).paint(P.red), box(0.03, 0.12, 0.03).at(-0.4, 0.04, 0).paint(P.frame), box(0.03, 0.12, 0.03).at(0.4, 0.04, 0).paint(P.frame)).turn("y", Math.PI / 2).at(0, 0, 0.5);
/** Washing on its pole. */
const laundry = (() => {
  const cloth = (x: number, w: number, h: number, mat: number, k: number) => box(w, h, 0.012, 0.003).warp("z", (a, b) => 0.03 * Math.sin(a * 24 + k + b * 2) * (0.55 - b / h), 0.035, 0.8).at(x, 1.72 - h / 2, 0.55).paint(mat);
  const shirt = (x: number, mat: number, k: number) => union(cloth(x, 0.44, 0.66, mat, k), box(0.66, 0.2, 0.014, 0.004).warp("z", a => 0.02 * Math.sin(a * 14 + k), 0.02, 0.4).at(x, 1.61, 0.55).paint(mat), tube(rounded([[x - 0.2, 1.68, 0.55], [x, 1.76, 0.55], [x + 0.2, 1.68, 0.55]], 0.05), 0.005).paint(P.white), tube([[x, 1.76, 0.55], [x, 1.84, 0.55]], 0.003).paint(P.stainless));
  return union(cylinder(0.014, 2.4, { axis: "x" }).at(0, 1.85, 0.55).paint(P.stainless), ...[-1.05, 1.05].map(x => tube(rounded([[x, 2.35, 0], [x, 2.35, 0.55], [x, 1.83, 0.55]], 0.06), 0.012).paint(P.frame)), shirt(-0.75, P.clothWhite, 0), shirt(-0.1, P.cloth, 2), cloth(0.6, 0.62, 1.0, P.clothWhite, 4));
})();

const wallLamp = union(box(0.1, 0.16, 0.02, 0.004).at(0, 0, 0.01).paint(P.dark), cylinder(0.055, 0.2, { r: 0.006 }).at(0, 0, 0.09).cut(cylinder(0.048, 0.1).at(0, -0.08, 0.09)).paint(P.dark), cylinder(0.046, 0.01).at(0, -0.06, 0.09).paint(P.lampWarm));
/** A lamp on an arm that lights a signboard. */
const signLamp = union(cylinder(0.035, 0.012, { axis: "z", r: 0.003 }).at(0, 0, 0.006).paint(P.dark), tube(rounded([[0, 0, 0], [0, 0.18, 0.12], [0, 0.18, 0.62]], 0.1), 0.011).paint(P.dark), box(0.3, 0.05, 0.11, 0.012).turn("x", 0.5).at(0, 0.15, 0.66).paint(P.dark), box(0.27, 0.008, 0.08).turn("x", 0.5).at(0, 0.128, 0.65).paint(P.lampWhite));
const camera = union(box(0.09, 0.09, 0.02, 0.006).at(0, 0, 0.01).paint(P.white), tube([[0, 0, 0.02], [0, -0.03, 0.09]], 0.012).paint(P.white), box(0.075, 0.07, 0.2, 0.016).turn("x", 0.3).at(0, -0.07, 0.14).paint(P.white), cylinder(0.027, 0.012, { axis: "z", r: 0.003 }).turn("x", 0.3).at(0, -0.1, 0.236).paint(P.black));
/** Canvas awning on its frame, 2 m. */
const awning = union(polygon([[0, 0.55], [0.95, 0.06], [0.95, 0.04], [0, 0.53]]).extrude(2).turn("y", -Math.PI / 2).warp("y", (x, _, z) => -0.02 * Math.abs(Math.sin(x * 3.14)) * Math.sin(z * 3.3), 0.02, 0.2).paint(P.cloth), polygon([[0.935, 0.06], [0.95, 0.06], [0.95, -0.16], [0.935, -0.16]]).extrude(2).turn("y", -Math.PI / 2).warp("z", (x, y) => 0.012 * Math.sin(x * 26) * Math.min(1, Math.max(0, 0.06 - y) * 6), 0.012, 0.4).paint(P.cloth), ...[-0.96, 0, 0.96].flatMap(x => [tube([[x, 0.5, 0], [x, 0.03, 0.92]], 0.012).paint(P.galvanised), tube([[x, 0.02, 0], [x, 0.02, 0.92]], 0.01).paint(P.galvanised)]), tube([[-0.98, 0.02, 0.92], [0.98, 0.02, 0.92]], 0.012).paint(P.galvanised));
/** Split curtain at a door. */
const noren = union(cylinder(0.014, 1.9, { axis: "x" }).at(0, 0.6, 0.1).paint(P.wood), ...[-0.675, -0.225, 0.225, 0.675].map((x, i) => box(0.435, 0.58, 0.008, 0.002).warp("z", (a, b) => 0.05 * Math.sin(a * 17 + i * 1.7) * (0.3 - b), 0.03, 0.6).at(x, 0.31, 0.1).paint(P.cloth)), ...[-0.85, 0.85].map(x => tube([[x, 0.6, 0], [x, 0.6, 0.1]], 0.01).paint(P.iron)));
const lantern = union(cylinder(0.075, 0.03, { r: 0.004 }).at(0, 0.62, 0).paint(P.black), cylinder(0.075, 0.03, { r: 0.004 }).at(0, 0.02, 0).paint(P.black), rect(0.32, 0.56, 0.14).at(0, 0.32).revolve().displace((_, y) => 0.006 * Math.abs(Math.sin(y * 95)), 0.006).paint(P.lampTint), tube([[0, 0.63, 0], [0, 0.75, 0]], 0.006).paint(P.black)).at(0, -0.75, 0.24).union(tube(rounded([[0, 0.02, 0], [0, 0.02, 0.24], [0, -0.02, 0.24]], 0.03), 0.009).paint(P.iron));
/** Outside steel stair, one storey of 3 m: two flights and a landing. */
const stairs = (() => {
  const parts: Field[] = [], n = 8, rise = 1.5 / n, run = 0.24;
  for (const [s, z, y0] of [[1, 0.42, 0], [-1, 1.28, 1.5]] as const) for (let i = 0; i < n; i++) {
    const x = s * (-0.96 + i * run);
    parts.push(box(run + 0.02, 0.006, 0.78).at(x, y0 + (i + 1) * rise, z).paint(P.tint), box(0.004, 0.04, 0.78).at(x - s * run / 2, y0 + (i + 1) * rise - 0.02, z).paint(P.tint));
  }
  for (const [s, z, y0] of [[1, 0.42, 0], [-1, 1.28, 1.5]] as const) for (const e of [-0.4, 0.4]) {
    const a: Vec3 = [s * -1.1, y0, z + e], b: Vec3 = [s * 0.86, y0 + 1.5, z + e], l = Math.hypot(1.96, 1.5), ang = Math.atan2(1.5, 1.96);
    parts.push(box(l, 0.2, 0.012, 0.002).turn("z", s * ang).at((a[0] + b[0]) / 2, y0 + 0.75, z + e).paint(P.tint), tube([[a[0], a[1] + 0.95, a[2]], [b[0], b[1] + 0.95, b[2]]], 0.017).paint(P.tint), tube([[a[0], a[1] + 0.5, a[2]], [b[0], b[1] + 0.5, b[2]]], 0.01).paint(P.tint));
    for (let k = 0; k <= 4; k++) { const t = k / 4; parts.push(tube([[a[0] + (b[0] - a[0]) * t, a[1] + 1.5 * t, a[2]], [a[0] + (b[0] - a[0]) * t, a[1] + 1.5 * t + 0.95, a[2]]], 0.011).paint(P.tint)); }
  }
  for (const [x, y] of [[1.3, 1.5], [-1.3, 3.0]] as const) {
    parts.push(box(0.9, 0.05, 1.7, 0.003).at(x, y - 0.025, 0.85).paint(P.tint));
    parts.push(tube([[x + Math.sign(x) * 0.43, y + 1, 0.03], [x + Math.sign(x) * 0.43, y + 1, 1.67], [x - Math.sign(x) * 0.4, y + 1, 1.67]], 0.017).paint(P.tint), cylinder(0.009, 1).repeat("z", 0.115, 15).at(x + Math.sign(x) * 0.43, y + 0.5, 0.85).paint(P.tint), cylinder(0.009, 1).repeat("x", 0.115, 7).at(x, y + 0.5, 1.67).paint(P.tint));
  }
  for (const x of [-1.72, 1.72]) for (const z of [0.05, 1.66]) parts.push(box(0.1, 3, 0.1, 0.004).cut(box(0.07, 3, 0.045).at(0, 0, 0.05)).cut(box(0.07, 3, 0.045).at(0, 0, -0.05)).at(x, 1.5, z).paint(P.tint));
  return union(parts);
})();
const ladder = union(...[-0.2, 0.2].map(x => cylinder(0.017, 3).at(x, 1.5, 0.2).paint(P.galvanised)), cylinder(0.011, 0.4, { axis: "x" }).repeat("y", 0.3, 10).at(0, 1.5, 0.2).paint(P.galvanised), ...[-0.2, 0.2].flatMap(x => [0.6, 2.4].map(y => tube([[x, y, 0], [x, y, 0.2]], 0.012).paint(P.galvanised))));
/** Tied-back cables and a junction box: what every back wall in the city has. */
const cables = union(...[0, 1, 2, 3].map(i => tube(Array.from({ length: 13 }, (_, k): Vec3 => [i * 0.022 - 0.04 + 0.018 * Math.sin(k * 1.3 + i), k * 0.25, 0.018 + 0.01 * Math.sin(k * 2.1 + i * 2)]), 0.006 + i % 2 * 0.003).paint(i === 2 ? P.white : P.cable)), box(0.16, 0.2, 0.08, 0.006).at(0.0, 1.7, 0.04).paint(P.grey), box(0.12, 0.014, 0.03, 0.003).repeat("y", 0.75, 4).at(0, 1.4, 0.014).paint(P.white));
/** Bay of a parapet's coping. */
const coping = polygon([[-0.02, 0], [-0.02, 0.05], [0.01, 0.06], [0.23, 0.045], [0.245, 0.035], [0.245, -0.04], [0.237, -0.04], [0.237, 0.0]]).extrude(1).turn("y", -Math.PI / 2).cut(box(0.006, 0.2, 0.6).at(0.49, 0, 0.1)).paint(P.tintMetal);

const lift = (f: Field) => f;
export const facade: Record<string, Piece> = {
  "win.slide": { field: sliding(1.65, 1.1), cell: 0.0045, size: [1.65, 1.1], back: true },
  "win.slide2": { field: sliding(1.2, 1.0), cell: 0.0045, size: [1.2, 1.0], back: true },
  "win.sweep": { field: sliding(1.75, 2.0, true), cell: 0.005, size: [1.75, 2.0], back: true },
  "win.fixed": { field: fixed(1.2, 1.5, 0.42), cell: 0.0045, size: [1.2, 1.5], back: true },
  "win.pane": { field: fixed(1.5, 1.7), cell: 0.005, size: [1.5, 1.7], back: true },
  "win.casement": { field: casement(0.65, 1.2), cell: 0.0045, size: [0.65, 1.2], back: true },
  "win.jalousie": { field: jalousie(0.5, 0.75), cell: 0.0035, size: [0.5, 0.75], back: true },
  "win.ribbon": { field: ribbon(1.4, 1.6), cell: 0.005, size: [1.4, 1.6], back: true },
  "win.curtain": { field: curtain(1.5, 3.8, 0.06), cell: 0.006, size: [1.5, 3.8], back: true },
  "win.fin": { field: curtain(1.2, 3.8, 0.28), cell: 0.006, size: [1.2, 3.8], back: true },
  "win.grille": { field: grille(1.3, 1.1), cell: 0.004, size: [1.3, 1.1] },
  "door.steel": { field: steelDoor(), cell: 0.0045, size: [0.94, 2.12], back: true },
  "door.service": { field: steelDoor(true), cell: 0.0045, size: [0.94, 2.12], back: true },
  "door.auto": { field: autoDoor, cell: 0.006, size: [2.0, 2.7], back: true },
  "shop.pane": { field: shopfront(1.6), cell: 0.006, size: [1.6, 2.7], back: true },
  "shop.shutter": { field: shutter(2.6, 2.6), cell: 0.005, size: [2.6, 2.95], back: true },
  "ac.unit": { field: acUnit(), cell: 0.0032 },
  "ac.small": { field: acUnit(0.66, 0.5), cell: 0.0032 },
  "ac.wall": { field: acBracket, cell: 0.0034 },
  "vent.hood": { field: hood(0.06), cell: 0.0022 },
  "vent.big": { field: hood(0.1), cell: 0.0028 },
  "vent.range": { field: rangeHood, cell: 0.003 },
  "pipe.down": { field: downpipe, cell: 0.004 },
  "pipe.slim": { field: slimDuct, cell: 0.004 },
  "pipe.conduit": { field: conduits, cell: 0.003 },
  "pipe.cables": { field: cables, cell: 0.003 },
  "pipe.duct": { field: duct, cell: 0.006 },
  "box.gas": { field: gasMeter, cell: 0.0032 },
  "box.power": { field: powerMeter, cell: 0.003 },
  "box.heater": { field: waterHeater, cell: 0.0035 },
  "box.mail": { field: mailboxes, cell: 0.0045 },
  "box.intercom": { field: intercom, cell: 0.002 },
  "balcony.bars": { field: railBars, cell: 0.004 },
  "balcony.panel": { field: railPanel, cell: 0.004 },
  "balcony.partition": { field: partition, cell: 0.004 },
  "balcony.laundry": { field: laundry, cell: 0.005 },
  "lamp.wall": { field: wallLamp, cell: 0.003 },
  "lamp.sign": { field: signLamp, cell: 0.0035 },
  "box.camera": { field: camera, cell: 0.0025 },
  "shop.awning": { field: awning, cell: 0.006 },
  "shop.noren": { field: noren, cell: 0.004 },
  "shop.lantern": { field: lantern, cell: 0.0035 },
  "stair.steel": { field: lift(stairs), cell: 0.007 },
  "stair.ladder": { field: ladder, cell: 0.005 },
  "roof.coping": { field: coping, cell: 0.005 },
};
void circle;
