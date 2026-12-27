// A commuter train of stainless steel, four doors to a side. x is along the track with the front at +x, y up from the
// top of the rails. The coloured band takes the instance's tint. Its skin is sheet metal with exact seams (panel.ts);
// what is under the floor, on the roof and the driver's cab are sculpted.
import { blend, box, cylinder, polygon, rail, rect, rounded, torus, tube, union, type Field, type Vec2, type Vec3 } from "@threert/sculpt";
import type { MeshData } from "@threert/three/virtual";
import { concat } from "../city/build.ts";
import { MATS, P, type Mat } from "../mats.ts";
import type { Piece } from "./index.ts";
import { Sheets, plate, type Region, type Sheet } from "./panel.ts";
import { pieceMesh } from "./piece.ts";

const L = 19.5, W = 2.95, H = 3.62, LOW = 0.98, half = W / 2, DOORS = [-7.35, -2.45, 2.45, 7.35], BOGIE = 6.9, NOSE = 7.52, ROUND = 0.035;
/** The front view, [across, up], as solid of a length. */
const section = (p: Vec2[], length: number, r = 0.04) => polygon(p.map(([z, y]): Vec2 => [y, z])).round(r).extrude(length, { axis: "x" });
const profile = (e: number): Vec2[] => { const h = half - e; return [[-h + 0.06, LOW + e], [h - 0.06, LOW + e], [h, LOW + 0.5], [h, 2.55], [h - 0.05, 3.1], [h - 0.2, 3.38 - e], [h - 0.62, H - 0.07 - e], [0, H - e], [-h + 0.62, H - 0.07 - e], [-h + 0.2, 3.38 - e], [-h + 0.05, 3.1], [-h, 2.55], [-h, LOW + 0.5]]; };
const both = (f: (s: number) => Field[]) => [-1, 1].flatMap(f);

function bogie(): Field {
  const wheel = union(cylinder(0.43, 0.12, { axis: "z", r: 0.01 }).cut(cylinder(0.33, 0.3, { axis: "z" }).at(0, 0, 0.19)).paint(P.iron), cylinder(0.455, 0.03, { axis: "z" }).at(0, 0, -0.06).paint(P.iron), cylinder(0.12, 0.2, { axis: "z", r: 0.01 }).paint(P.steel));
  return union(...both(s => [...[-1.05, 1.05].flatMap(x => [(s < 0 ? wheel.turn("y", Math.PI) : wheel).at(x, 0.43, s * 0.58), box(0.34, 0.3, 0.16, 0.04).at(x, 0.45, s * 0.98).paint(P.dark), torus(0.1, 0.018, "z").at(x, 0.45, s * 1.06).paint(P.steel)]), blend(0.05, box(2.5, 0.17, 0.13, 0.03).at(0, 0.68, s * 0.98), box(1.0, 0.22, 0.13, 0.03).at(0, 0.58, s * 0.98)).paint(P.dark), cylinder(0.24, 0.26, { r: 0.05 }).at(0, 0.88, s * 0.98).cut(torus(0.24, 0.02).at(0, 0.88, 0).at(0, 0, s * 0.98)).paint(P.rubber)]), box(0.4, 0.2, 1.9, 0.03).at(0, 0.62, 0).paint(P.dark), ...[-1.05, 1.05].map(x => cylinder(0.08, 1.2, { axis: "z" }).at(x, 0.43, 0).paint(P.steel)));
}
/** Half of the front view from the sill to the middle of the roof, with the metres along it as its measure. */
const side = rail([[half - 0.06, LOW], [half, LOW + 0.5], [half, 2.55], [half - 0.05, 3.1], [half - 0.2, 3.38], [half - 0.62, H - 0.07], [0, H]].map(([z, y]): Vec2 => [-z, y]), { radius: i => [0, 1.2, 1.6, 0.35, 0.2, 0.8, 0][i], tolerance: 0.0008, turn: 0.2 });
const points = side.points.filter((p, i, a) => !i || p.at - a[i - 1].at > 1e-5), LAST = points[points.length - 1].at;
/** Where the side is at a height. */
const up = (y: number) => { const i = Math.max(1, points.findIndex(p => p.y >= y)), a = points[i - 1], b = points[i]; return a.at + (b.at - a.at) * (y - a.y) / (b.y - a.y); };
function sheet(s: number): Sheet {
  return (u, v) => {
    let i = 1; while (i < points.length - 1 && points[i].at < v) i++; const a = points[i - 1], b = points[i], t = (v - a.at) / (b.at - a.at), x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, nx = a.nx + (b.nx - a.nx) * t, ny = a.ny + (b.ny - a.ny) * t, l = Math.hypot(nx, ny);
    return { p: [u, y, -s * x], n: [0, ny / l, -s * nx / l], u: [1, 0, 0], v: [0, -nx / l * -1 * -1, 0].map((_, c) => c === 1 ? Math.abs(nx / l) : c === 2 ? -s * (b.x - a.x) / (Math.hypot(b.x - a.x, b.y - a.y) || 1) : 0) as unknown as Vec3 };
  };
}
const BAND = [up(1.66), up(1.79)], TOP = [up(2.95), up(3.04)], ROOF = up(3.36);
const skin = (_: number, v: number): Mat => (v > BAND[0] && v < BAND[1]) || (v > TOP[0] && v < TOP[1]) ? MATS.tint : v > ROOF ? MATS.grey : MATS.stainless;

/** The skin of a car, its cabins behind the panes. */
function body(kind: "head" | "middle" | "power"): MeshData {
  const s = new Sheets(), head = kind === "head", from = -L / 2 + ROUND, to = head ? NOSE : L / 2 - ROUND, doors = head ? [-7.35, -2.45, 2.45, 6.6] : DOORS, inner: Region[] = [];
  const pane = (x: number, y0: number, y1: number, w: number, r = 0.075): Region => { const a = up(y0), b = up(y1), v = (a + b) / 2, h = b - a; return { outline: plate(x, v, w, h, r), depth: -0.004, mat: MATS.gasket, inner: [{ outline: plate(x, v, w - 0.044, h - 0.044, r - 0.022), depth: 0.012, mat: MATS.cabin, side: MATS.gasket }] }; };
  const y0 = 1.145, y1 = 3.075;
  for (const x of doors) {
    const a = up(y0), b = up(y1), v = (a + b) / 2, h = b - a, leaf = (e: number): Region => ({ outline: plate(x + e * 0.3215, v, 0.629, h - 0.05, 0.012), depth: 0.014, mat: skin, side: MATS.stainless, inner: [pane(x + e * 0.3215, 1.99, 2.86, 0.45), { outline: plate(x + e * 0.055, up(1.9), 0.03, 0.16, 0.012), depth: 0.026, mat: MATS.steel }] });
    inner.push({ outline: plate(x, v, 1.33, h, 0.05), depth: 0.03, mat: MATS.black, side: MATS.steel, inner: [leaf(-1), leaf(1)] });
    // The lamp over the door that tells it is open.
    inner.push({ outline: plate(x + 0.82, up(3.16), 0.07, 0.05, 0.02), depth: -0.012, mat: MATS.tailLamp, side: MATS.black });
  }
  const stops = [from + 0.3, ...doors.flatMap(x => [x - 0.68, x + 0.68]), head ? to + 0.18 : to - 0.3];
  for (let i = 0; i < stops.length; i += 2) { const a = stops[i] + 0.2, c = stops[i + 1] - 0.2; if (c - a < 0.5) continue; const n = c - a > 2.4 ? 2 : 1; for (let k = 0; k < n; k++) inner.push(pane(a + (c - a) * (k + 0.5) / n, 1.94, 2.88, (c - a) / n - (n > 1 ? 0.05 : 0), 0.09)); }
  // Seams between the sheets, and the plate with the car's number.
  for (const x of [-4.9, 0, 4.9]) if (x < to - 1) for (const [a, b] of [[1.02, 1.62], [1.83, 1.9]]) inner.push({ outline: plate(x + 0.02, (up(a) + up(b)) / 2, 0.006, up(b) - up(a)), depth: 0.004, mat: MATS.steel });
  const us: number[] = []; for (let x = Math.ceil(from / 1.6) * 1.6; x < to - 0.1; x += 1.6) us.push(x + 0.013);
  const vs = [...points.slice(1, -1).map(p => p.at), ...BAND, ...TOP, ROOF].sort((a, b) => a - b).filter((v, i, a) => !i || v - a[i - 1] > 1e-4);
  const rows = [0, ...vs, LAST];
  for (const e of [-1, 1]) {
    const at = sheet(e), flip = e < 0; s.lay(at, { outline: [[from, 0], [to, 0], [to, LAST], [from, LAST]], depth: 0, mat: skin, inner }, us, vs, flip);
    // The ends turn in with a round edge; between it and the gangway is the end sheet.
    for (const end of head ? [-1] : [-1, 1]) {
      const steps = 4, ring = Array.from({ length: steps + 1 }, (_, k) => { const f = k / steps * Math.PI / 2, d = ROUND * (1 - Math.cos(f)), x = end * (L / 2 - ROUND + ROUND * Math.sin(f)); return rows.map(v => { const q = at(0, v), c = Math.cos(f); return { p: [x, q.p[1] - q.n[1] * d, q.p[2] - q.n[2] * d] as Vec3, n: [end * Math.sin(f), q.n[1] * c, q.n[2] * c] as Vec3 }; }); });
      s.skin(ring, (_, k) => skin(0, (rows[k] + rows[k + 1]) / 2), flip === end > 0);
      const last = ring[steps], mid = last.map(q => ({ p: [q.p[0], q.p[1], e * 0.44] as Vec3, n: q.n })); s.skin([last, mid], (_, k) => rows[k] > ROOF ? MATS.grey : MATS.stainless, flip === end > 0);
    }
  }
  return s.mesh();
}
/** What hangs under the floor. */
function under(): Field {
  return union(...both(s => [box(3.1, 0.52, 0.7, 0.03).cut(box(0.03, 0.7, 0.06).repeat("x", 0.52, 5).at(0, 0, s * 0.35)).at(-1.8, 0.66, s * 0.98).paint(P.grey), box(1.5, 0.45, 0.6, 0.03).cut(box(1.2, 0.03, 0.06).repeat("y", 0.075, 5).at(0, 0, s * 0.3)).at(1.0, 0.7, s * 1.0).paint(P.dark), box(1.2, 0.5, 0.7, 0.05).at(3.1, 0.67, s * 0.95).paint(P.grey)]),
    box(L - 0.12, 0.14, 2.78, 0.02).at(0, 0.965, 0).paint(P.dark), tube([[-5, 0.86, 0.5], [5, 0.86, 0.5]], 0.03).paint(P.steel));
}
function roof(kind: "head" | "middle" | "power"): Field {
  const top = H - 0.05, parts: Field[] = [];
  parts.push(box(3.5, 0.36, 1.85, 0.09).cut(box(0.035, 0.05, 1.3, 0.008).repeat("x", 0.085, 11).at(-0.95, 0.18, 0)).at(kind === "power" ? 1.5 : 0, top + 0.16, 0).paint(P.white), cylinder(0.42, 0.04, { r: 0.008 }).at(kind === "power" ? 2.4 : 0.9, top + 0.345, 0).paint(P.dark), ...(kind === "head" ? [-8.2] : [-8.2, 8.2]).map(x => box(0.5, 0.14, 0.7, 0.04).at(x, top + 0.02, 0).paint(P.white)));
  if (kind === "power") { const x = -5.4; parts.push(box(1.9, 0.06, 0.07, 0.01).at(x, top + 0.24, 0.5).mirror("z").paint(P.dark), box(0.07, 0.06, 1.1, 0.01).at(x - 0.8, top + 0.24, 0).paint(P.dark), ...both(s => [-0.8, 0.8].map(e => cylinder(0.05, 0.22, { r: 0.012 }).at(x + e, top + 0.12, s * 0.5).paint(P.porcelain))), tube([[x - 0.8, top + 0.27, 0], [x + 0.85, top + 0.8, 0]], 0.035).paint(P.dark), tube([[x + 0.85, top + 0.8, 0], [x - 0.35, top + 1.36, 0]], 0.026).paint(P.dark), ...both(s => [tube([[x + 0.85, top + 0.8, 0], [x - 0.35, top + 1.36, s * 0.42]], 0.014).paint(P.dark)]), ...[-0.16, 0.16].map(e => tube(rounded([[x - 0.35 + e, top + 1.24, -0.88], [x - 0.35 + e, top + 1.4, -0.6], [x - 0.35 + e, top + 1.4, 0.6], [x - 0.35 + e, top + 1.24, 0.88]], 0.16), 0.018).paint(P.steel)), box(0.4, 0.02, 0.05).at(x - 0.35, top + 1.37, 0.5).mirror("z").paint(P.steel)); }
  return union(...parts);
}
/** The driver's end, from the last door on. */
function cab(): Field {
  const all = section(profile(0), L).and(polygon([[NOSE + 0.006, 0], [NOSE + 0.006, 5], [L / 2 - 0.55, 5], [L / 2 - 0.12, 2.2], [L / 2, 1.75], [L / 2, 0]]).round(0.12).extrude(9), 0.08).and(polygon([[-L / 2, -half], [-L / 2, half], [L / 2 - 0.5, half], [L / 2, half - 0.28], [L / 2, -half + 0.28], [L / 2 - 0.5, -half]]).round(0.1).extrude(9).turn("x", Math.PI / 2), 0.03), solid = all.and(box(3, 9, 9).at(NOSE + 0.006 + 1.5, 2, 0));
  const front = box(1.4, 1.12, 2.36, 0.12).at(L / 2 - 0.35, 2.56, 0), pane = rect(0.62, 0.82, 0.07).extrude(9).at(8.2, 2.42, 0), open = union(front, pane), lamps = box(0.6, 0.19, 0.36, 0.05).at(L / 2 - 0.1, 1.48, 0.82).mirror("z");
  const bands = union(box(L * 2, 0.13, 9).at(0, 1.725, 0), box(L * 2, 0.09, 9).at(0, 2.995, 0));
  // One solid with hollows, not shells in shells: what lies in a hollow is painted on its floor.
  return union(solid.cut(union(open, lamps).cut(solid.grow(-0.03))).paint(P.stainless), solid.grow(0.001).cut(solid.grow(-0.02)).and(bands).cut(union(open, lamps)).paint(P.tint), solid.grow(-0.022).and(front).paint(P.carGlass), solid.grow(-0.022).and(pane).paint(P.cabin), solid.grow(-0.018).and(lamps).paint(P.headlamp),
    box(0.03, 0.2, 1.1, 0.01).at(L / 2 - 0.43, 3.0, 0).paint(P.lampAmberBright), box(0.5, 0.42, 2.2, 0.06).at(L / 2 - 0.28, 0.76, 0).paint(P.dark), cylinder(0.13, 0.5, { axis: "x", r: 0.02 }).at(L / 2 + 0.12, 0.88, 0).paint(P.steel), tube([[L / 2 - 0.02, 2.02, 0.3], [L / 2 - 0.12, 2.5, -0.3]], 0.012).paint(P.black));
}
function car(kind: "head" | "middle" | "power"): MeshData {
  const cast = (field: Field, cell = 0.014) => pieceMesh({ field, cell }), gate = (x: number) => rect(0.95, 2.1, 0.06).extrude(0.24).cut(rect(0.8, 1.95, 0.05).extrude(0.05).repeat("z", 0.08, 1)).turn("y", Math.PI / 2).at(x, 2.12, 0).paint(P.rubber);
  return concat([body(kind), cast(under()), cast(roof(kind)), cast(bogie().at(-BOGIE, 0, 0)), cast(bogie().at(BOGIE, 0, 0)), ...(kind === "head" ? [-L / 2 - 0.09] : [-L / 2 - 0.09, L / 2 + 0.09]).map(x => cast(gate(x))), ...(kind === "head" ? [cast(cab(), 0.012)] : [])]);
}
export const train: Record<string, Piece> = Object.fromEntries((["head", "middle", "power"] as const).map(k => [`train.${k}`, { mesh: () => car(k), smooth: true }]));
