// A measured street elevation uses the same openings, fitted rooms, layers and
// parts as a generated shop. Each course can have its own use and window pitch.
import earcut from "earcut";
import { mount, type WallSurvey } from "../../src/elevations.ts";
import type { Band, Lettering } from "../../src/survey/elevations.ts";
import { EMISSIVE, FLOOD, GLASS, INDOOR, layer } from "../layers.ts";
import { type Builder, look, seated, type V3 } from "./build.ts";
import { Dice, type City, type Building } from "./data.ts";
import { seedOf } from "./behind.ts";
import { within, type Facet, type Pt } from "./mass.ts";
import { room, shopPlan, type Rooms, type Trade } from "./interior.ts";
import { write, type Plane } from "./text.ts";
import { doorDecals } from "./paper.ts";
import { DISPLAY_GLASS } from "../../src/glazing.ts";
import { cornerBoard } from "./corner-board.ts";
import { recessedEntry, shutterReturn } from "./entry.ts";
import { entryRoom, shopBays } from "./doorway.ts";

const alloy = (color: number, rough = 0.32, metal = 0.58) => look(color, layer.metal, rough, metal);
const enamel = (color: number) => look(color, layer.paint, 0.43);
const rail = alloy(0x77868b), gasket = enamel(0x20292d), steel = alloy(0x394653), shadow = look(0x182126, INDOOR);
const granite = look(0x5f6464, layer.granite, 0.43), white = alloy(0xd3d7d0, 0.28);
const lamp = (color: number, power: number) => ({ ...look(color, EMISSIVE, 0.33, power), cavity: 38 });
const trim = { bevel: 0, skip: "b" };
const ribs = { bevel: 0, skip: "bdt" };
const inset = { bevel: 0, skip: "lr" };
const at = (p: Plane, u: number, v: number, d: number): V3 =>
  [p.o[0] + p.tx * u + p.nx * d, p.o[1] + v, p.o[2] + p.tz * u + p.nz * d];
function plane(w: WallSurvey, u = 0, y = 0, d = 0, yaw = 0): Plane {
  const { x, y: v, z, tx, tz, nx, nz } = mount(w, u, y, d, yaw);
  return { o: [x, v, z], tx, tz, nx, nz };
}
function chord(p: Plane, a: number, c: number, d0: number, d1: number) {
  const o = at(p, a, 0, d0), end = at(p, c, 0, d1), w = Math.hypot(end[0] - o[0], end[2] - o[2]);
  const tx = (end[0] - o[0]) / w, tz = (end[2] - o[2]) / w;
  return { o, tx, tz, nx: -tz, nz: tx, w };
}

function sign(b: Builder, w: WallSurvey, s: Lettering) {
  const [u, v] = s.at, [width, height] = s.size, W = width / 2, H = height / 2;
  const d = s.depth ?? (w.depth ?? 0.12) + (w.bow ?? 0) + 0.42, p = plane(w, u, v, d, s.yaw);
  const { o, tx, tz } = p, lit = s.mount !== "roof" && s.mount !== "paint", box = s.panel !== undefined;
  if (box) {
    const panel = s.panel!;
    // Make the panel the front of the cabinet. A second broad face 13 mm
    // behind it can poke through after simplification or depth quantisation.
    const face = lit ? lamp(panel, s.mount === "light" ? 0.38 : 0.22) : look(panel, FLOOD, 0.65, 0.18);
    b.slab(o, tx, tz, -W, W, -H, H, -0.205, 0, face, { bevel: 0, skip: "btdlr" });
    b.slab(o, tx, tz, -W, W, -H, H, -0.205, 0, steel, { bevel: 0, skip: "ftdlr" });
    for (const e of [-1, 1]) {
      const x = e * (W + 0.032), y = e * (H + 0.032);
      b.slab(o, tx, tz, x - 0.032, x + 0.032, -H, H, -0.21, 0.026, steel, { bevel: 0, skip: "dt" });
      b.slab(o, tx, tz, -W - 0.064, W + 0.064, y - 0.032, y + 0.032, -0.21, 0.026, steel, { bevel: 0 });
    }
    if (s.mount === "roof") {
      const bottom = Math.min(-H - 0.2, w.bands.at(-1)![0] - v - 0.8);
      for (let x = -W + 0.4; x < W; x += 1.76) {
        b.slab(o, tx, tz, x - 0.074, x + 0.074, bottom, H - 0.09, -0.39, -0.204, rail, ribs);
        b.bar([at(p, x, H * 0.55, -0.34), at(p, x, bottom, -2.1)], 0.067, rail, 5);
        b.bar([at(p, x, -H - 0.1, -0.29), at(p, x, -H - 0.1, 0.72)], 0.028, steel, 5);
        b.slab(o, tx, tz, x - 0.14, x + 0.14, -H - 0.17, -H + 0.03, 0.61, 0.81, steel, trim);
      }
    }
  } else {
    for (const y of [-H * 0.54, H * 0.54]) {
      b.slab(o, tx, tz, -W, W, y - 0.014, y + 0.014, -0.07, -0.024, steel, trim);
      for (let a = -W + 0.25; a < W; a += 1.3) b.slab(o, tx, tz, a, a + 0.035, y - 0.024, y + 0.024, -Math.max(0.12, d), -0.067, steel, trim);
    }
  }
  if (s.text) write(b, { ...p, o: at(p, 0, 0, box ? 0.046 : 0.022) }, s.text, 0, 0, width * (box ? 0.91 : 1), height * (box ? 0.69 : 1), {
    font: s.font ?? 2, vertical: s.vertical, fit: true,
    look: lit ? lamp(s.ink, 0.72) : look(s.ink, FLOOD, 0.45, 0.44), side: rail,
    raise: box ? 0 : Math.min(0.084, height * 0.09)
  });
}

/** The behind-glass volume is fitted to the real footprint. The strip between
 * the floor and the curtain wall reveals the depth when seen up close. */
function retail(b: Builder, city: City, q: Building, f: Facet, w: WallSurvey, low: number, top: number,
  use: Band, rooms: Rooms, frame: number, floorIndex: number, approaches: Rooms) {
  const trade: Trade = use === "shelves" ? "books" : use === "cafe" ? "food" : "office";
  const start = b.placed.length, p = plane(w), { o, tx, tz } = p, turn = Math.atan2(-tz, tx), metal = alloy(frame);
  const ground = floorIndex === 0;
  if (ground && w.entrance && recessedEntry(b,city,q,f,w,p,w.entrance,top,rooms,trade)) return;
  const { shutter, span, pad, bays } = shopBays(ground ? w : {...w, shutterEnd: undefined, door: undefined});
  if (shutter) shutterReturn(b,city,p,w.width,shutter,top);
  const roomList = ground ? rooms : [];
  for (const [i, { a,c,count,pitch:width,index:door,passage }] of bays.entries()) {
    const d = new Dice(q.id, i, floorIndex, 1127);
    const plan = ground && approaches.length
      ? entryRoom(f,a+0.04,c-0.04,(x,z)=>within(q,x,z),[...rooms,...approaches],passage)
      : shopPlan(f, a+0.04,c-0.04,(x,z)=>within(q,x,z),roomList);
    const sill = ground ? city.ground(f.x + f.tx * ((a + c) / 2), f.z + f.tz * ((a + c) / 2)) + 0.17 - w.base : low + 0.24;
    const height = Math.min(ground ? 3.86 : 5.36, top - sill - 0.28);
    // A tall café or lobby exposes another level of beams and light tracks.
    // The floor below needs clear display glass for people on the pavement.
    const display = ground && (use === "shelves" || !!w.exhibition || w.takeaway===true);
    const coat = ground ? display ? DISPLAY_GLASS : 0xbac9cb : d.pick([0x465966, 0x526979, 0x384c5b, 0x5c6d7c]);
    if (plan) {
      const entry = passage && plan.depth>1.45 ? passage : undefined;
      room(b, f, plan, sill + w.base, height, trade, d, roomList, ground ? 0.63 : 0.37,
        ground ? { name:w.building, passage:entry, exhibition:w.exhibition, takeaway:w.takeaway } : undefined);
      b.slab(o, tx, tz, a, c, sill - 0.20, sill, -0.34, 0.16, granite, inset);
      b.slab(o, tx, tz, a, c, sill + height, top - 0.06, -0.38, 0.07, shadow, trim);
      if (!ground && plan.depth > 1.74) {
        const lower = sill + height - 1.17;
        for (const v of [0.52, Math.min(plan.depth - 0.24, 2.55)]) {
          b.slab(o, tx, tz, plan.left, plan.right, lower + 0.35, lower + 0.418, -v - 0.06, -v + 0.06, gasket, trim);
          for (let u = plan.left + 0.39; u < plan.right - 0.15; u += 1.03) {
            b.bar([at(p, u, lower + 0.4, -v), at(p, u, sill + height, -v)], 0.014, steel, 4);
            b.slab(o, tx, tz, u - 0.066, u + 0.066, lower + 0.225, lower + 0.38, -v - 0.066, -v + 0.066, gasket, trim);
            b.slab(o, tx, tz, u - 0.048, u + 0.048, lower + 0.21, lower + 0.227, -v - 0.046, -v + 0.046, lamp(0xfff2d4, 1.26), trim);
          }
        }
        // Handrail and a narrow ledge in front of the café seating.
        b.slab(o, tx, tz, a, c, sill + 0.98, sill + 1.039, -0.29, -0.195, steel, trim);
        for (let u = a + 0.09; u < c; u += 1.22)
          b.bar([at(p, u, sill, -0.24), at(p, u, sill + 0.98, -0.24)], 0.018, steel, 5);
      }
      if (height > 3.18 && ground) for (let u = a + 0.69; u < c - 0.36; u += 1.38)
        b.slab(o, tx, tz, u - 0.23, u + 0.23, sill + height - 0.082, sill + height - 0.041, -0.95, -0.66, lamp(0xffedd0, 0.82), trim);
    } else {
      b.slab(o, tx, tz, a, c, low, top, -0.15, -0.09, shadow, trim);
    }
    for (let j = 0; j < count; j++) {
      const u = a + (j + 0.5) * width;
      if (plan && plan.depth > 1.45 && j === door) {
        const sx = width / 2;
        b.put("door.auto", ...at(p, u, sill, -0.055), turn, { sx, tint: frame });
        doorDecals(b,p,u,sill,-0.055,sx);
        const tint = display ? DISPLAY_GLASS : 0xffffff;
        for (const e of [-1, 1]) b.put("glass.pane", ...at(p, u + e * 0.475 * sx, sill + 1.07, -0.088), turn, { sx: 0.89 * sx, sy: 2.02, tint });
        b.put("glass.pane", ...at(p, u, sill + 2.41, -0.092), turn, { sx: 1.89 * sx, sy: 0.45, tint });
        b.slab(o, tx, tz, u - width / 2, u + width / 2, sill + 2.69, sill + height, -0.12, 0.12, steel, trim);
      } else {
        b.put("glass.pane", ...at(p, u, sill + height / 2, -0.05), turn, { sx: width - 0.038, sy: height, tint: coat });
        b.slab(o, tx, tz, u - width / 2, u + width / 2, sill, sill + 0.13, -0.11, 0.086, steel, trim);
        if (ground) b.slab(o, tx, tz, u - width / 2, u + width / 2, sill + 1.02, sill + 1.057, -0.082, -0.032, white, trim);
      }
      b.slab(o, tx, tz, u - width / 2 - 0.026, u - width / 2 + 0.026, sill, top, -0.13, 0.056, metal, ribs);
    }
    for (const u of [a, c]) b.slab(o, tx, tz, u - 0.095, u + 0.095, low, top, -0.39, 0.14, metal, trim);
    if (plan) {
      for (const [l, r] of [[a, plan.left], [plan.right, c]]) if (r - l > 0.007)
        b.slab(o, tx, tz, l, r, low, top, -0.35, -0.093, steel, trim);
    }
  }
  for (const [a, c] of [[0, pad], [span - pad, span]])
    b.slab(o, tx, tz, a, c, low, top, -0.37, 0.03, ground ? granite : steel, trim);
  b.slab(o, tx, tz, 0, span, top - 0.24, top, -0.23, 0.29, metal, trim);
  if (ground) b.slab(o, tx, tz, 0, span, low - 1.5, low + 0.02, -0.22, 0.02, granite, trim);
  if (w.brace) for (const end of [0, w.width]) {
    const to = end < 1 ? 1 : -1;
    b.bar([at(p, end + to * 0.51, low + 0.15, 0.17), at(p, end + to * 2.72, top - 0.09, 0.17)], ground ? 0.29 : 0.16, metal, 8);
  }
  const label = w.signs?.filter(s => !s.vertical).find(s => Math.abs(s.at[1] - (low + top) / 2) < 4);
  const service = ground && w.exhibition ? "exhibition" : ground && w.takeaway ? "takeaway" : trade;
  b.trace?.tag(b.placed, start, { tenant: { trade: service, name: label?.text.replace(/ /g, "") ?? service, sign: "survey", front: "glazed" } });
}

/** Unobserved steps and machine rooms keep the measured roofline. */
function above(b: Builder, f: Facet, y: number) {
  if (y >= f.y1 - 0.02) return;
  const outline = f.outline ?? [[0, f.y0], [f.w, f.y0], [f.w, f.y1], [0, f.y1]];
  const path: Pt[] = [];
  for (let i = 0; i < outline.length; i++) {
    const [a, low] = outline[i], [c, high] = outline[(i + 1) % outline.length];
    if (low >= y) path.push([a, low]);
    if ((low > y && high < y) || (low < y && high > y)) path.push([a + (c - a) * (y - low) / (high - low), y]);
  }
  const first = b.pos.length / 3;
  for (const [u, v] of path) b.vertex(f.x + f.tx * u, v, f.z + f.tz * u, f.nx, 0, f.nz, rail);
  for (const k of earcut(path.flat())) b.idx.push(first + k);
}

/** One planar unit of a curved façade. Keep the mullion section independent
 * from the joint. At street level it casts a shadow on the recessed glass. */
function bay(b: Builder, g: Plane & { w: number }, from: number, to: number,
  use: Band, color: number | undefined, frame: number, number: number, d: Dice, last: boolean) {
  const { o, tx, tz, w } = g, height = to - from, metal = alloy(frame);
  const l = Math.min(0.32, height * 0.24);
  if (use === "panel" || use === "tile") {
    const rows = Math.max(1, Math.round(height / (use === "panel" ? 1.12 : 0.65)));
    // Recess the joints. A single skin avoids competing broad surfaces.
    b.slab(o, tx, tz, 0, 0.012, from, to, -0.17, -0.029, steel, ribs);
    b.slab(o, tx, tz, w - 0.012, w, from, to, -0.17, -0.029, steel, ribs);
    for (let k = 0; k < rows; k++) {
      const a = from + height * k / rows, c = from + height * (k + 1) / rows;
      b.slab(o, tx, tz, 0.01, w - 0.01, a, a + 0.022, -0.161, -0.029, steel, inset);
      b.slab(o, tx, tz, 0.01, w - 0.01, a + 0.022, c, -0.15, 0, use === "tile"
        ? look(color ?? 0x9d9e94, layer.tileNicho, 0.42) : alloy(color ?? 0xb1b4b6, 0.43, 0.26), trim);
    }
    return;
  }
  if (use === "louvre") {
    b.slab(o, tx, tz, 0, w, from, to, -0.11, -0.07, gasket, trim);
    for (let y = from + 0.035; y < to; y += 0.128) b.slab(o, tx, tz, 0, w, y, y + 0.041, -0.075, 0.042, metal, inset);
    b.slab(o, tx, tz, 0, 0.06, from, to, -0.1, 0.06, rail, ribs);
    return;
  }
  if (use === "window" || use === "fin") {
    const make = use === "fin" ? 0.67 : 0.4;
    const seat = seated(seedOf(use === "fin" ? "slats" : d.chance(0.27) ? "lit" : "bare", 0.63, d.next()), make);
    const glass = { ...look(0xffffff, GLASS, 0.063), edge: seat.edge, extra: seat.extra };
    const pane = (x: number, y: number) => at(g, x, y, -0.025);
    b.quad(pane(0, from), pane(w, from), pane(w, to), pane(0, to), glass, seat.cavity, [-w / 2, -0.85, w / 2, 1.77]);
    b.slab(o, tx, tz, 0, w, from, from + l, -0.09, 0.04, steel, inset);
  } else if (use === "frame") {
    b.slab(o, tx, tz, 0, w, from, to, -0.42, -0.38, shadow, trim);
    for (const y of [from + 0.2, (from + to) / 2])
      b.slab(o, tx, tz, 0, w, y, y + 0.11, -0.38, 0.02, metal, inset);
    const angle = number % 2 === 0 ? [from, to] : [to, from];
    b.bar([at(g, 0, angle[0], -0.064), at(g, w, angle[1], -0.064)], 0.043, rail, 5);
    for (let y = from + 0.1; y < to; y += 0.38)
      b.slab(o, tx, tz, 0, w, y, y + 0.065, -0.24, -0.16, steel, trim);
  } else {
    // Reflective spandrels hide structure and LED power supplies. Vary the tint
    // between panes, keeping clear glass at inhabited floors.
    const reflective = alloy(color ?? d.pick([0x344656, 0x384857, 0x35475a, 0x3e505d, 0x30404d]), 0.084, 0.62);
    b.quad(at(g, 0, from, 0), at(g, w, from, 0), at(g, w, to, 0), at(g, 0, to, 0), reflective);
  }
  const fin = use === "fin", depth = fin ? 0.3 : 0.12;
  for (const x of last ? [0, w] : [0]) {
    b.slab(o, tx, tz, x - 0.046, x + 0.046, from, to, -0.061, 0.026, gasket, ribs);
    b.slab(o, tx, tz, x - 0.019, x + 0.019, from, to, 0.025, depth, metal, ribs);
    b.slab(o, tx, tz, x - 0.028, x + 0.028, from, to, depth, depth + 0.015, fin ? white : metal, ribs);
    if (fin || number % 3 === 1) b.slab(o, tx, tz, x - 0.052, x + 0.052, from + 0.16, from + 0.267, 0.018, depth + 0.04, steel, trim);
  }
  b.slab(o, tx, tz, 0, w, to - 0.061, to, -0.09, 0.087, metal, inset);
  if (height > 3 && fin) b.slab(o, tx, tz, 0, w, to - 0.75, to - 0.711, -0.045, 0.038, rail, inset);
}

export function elevation(b: Builder, city: City, q: Building, f: Facet, w: WallSurvey, rooms: Rooms, approaches: Rooms = []) {
  const p = plane(w), { o, tx, tz } = p, frame = w.frame ?? 0x949fa6;
  const left = -(w.returns?.[0] ?? 0), right = w.width + (w.returns?.[1] ?? 0);
  const count = Math.max(1, Math.round((right - left) / w.pitch)), step = (right - left) / count;
  const depth = (u: number) => (w.depth ?? 0.12) + (w.bow ?? 0) * (1 - ((u - left) * 2 / (right - left) - 1) ** 2);
  let bottom = 0;
  for (const [floorIndex, [high, use, color]] of w.bands.entries()) {
    const top = Math.min(high, f.y1 - w.base);
    if (top < bottom + 0.15) break;
    const shop = use === "cafe" || use === "shelves" || use === "lobby";
    if (shop) retail(b, city, q, f, w, bottom, top, use, rooms, frame, floorIndex, approaches);
    for (let i = 0; i < count; i++) {
      const a = left + step * i, c = left + step * (i + 1), unit = chord(p, a, c, depth(a), depth(c));
      if (shop) {
        // A double skin: the outer assembly is held off the clear shop glass.
        if (floorIndex > 0) {
          const { o: base, tx: ux, tz: uz, w: span } = unit;
          b.slab(base, ux, uz, -0.034, 0.034, bottom, top, -0.046, 0.094, alloy(frame), ribs);
          for (const y of [bottom + 0.12, top - 0.25]) {
            b.slab(base, ux, uz, 0, span, y, y + 0.082, -0.07, 0.08, rail, inset);
            b.slab(base, ux, uz, -0.032, 0.032, y, y + 0.082, -depth(a), -0.04, rail, trim);
          }
          const panels = [0x586e7d, 0x4a5b71, 0x637582, 0x455161];
          const finish = alloy(panels[i % panels.length], 0.14, 0.54);
          // Opaque glass at slab edges and services masks the void behind it.
          for (const [lo, hi] of [[bottom, bottom + 0.92], [top - 0.86, top]]) {
            b.slab(base, ux, uz, 0.025, span - 0.025, lo, hi, -0.097, -0.024, finish, trim);
            b.slab(base, ux, uz, 0.025, span - 0.025, lo, lo + 0.045, -0.028, 0.05, rail, inset);
          }
          if (i % 5 === 0) {
            b.slab(base, ux, uz, 0, span * 0.78, bottom + 0.91, top - 0.85, -0.127, -0.06, finish, trim);
            for (let k = 0; k < 14; k++) {
              const v = bottom + 1.12 + k * 0.18;
              if (v + 0.62 > top - 0.87) break;
              b.bar([at(unit, 0.04, v, -0.046), at(unit, span * 0.73, v + 0.55, -0.046)], 0.012, rail, 4);
            }
          }
        }
      } else bay(b, unit, bottom, top, use, color, frame, i, new Dice(q.id, floorIndex, i, 1623), i === count - 1);
      if (!shop && (floorIndex === w.bands.length - 1 || w.bands[floorIndex + 1][1] === "frame")) {
        b.slab(unit.o, unit.tx, unit.tz, 0, unit.w, top - 0.083, top, -Math.max(depth(a), depth(c)) - 0.27, 0.185, rail, inset);
      }
    }
    if (!shop || floorIndex > 0) for (const edge of [left, right]) {
      const boundary = edge === left ? 0 : w.width;
      b.slab(o, tx, tz, Math.min(edge, boundary) - 0.052, Math.max(edge, boundary) + 0.052, bottom, top, -0.14, depth(edge), alloy(frame), trim);
    }
    bottom = top;
  }
  above(b, f, w.base + bottom);
  for (const board of w.signs ?? []) {
    if (board.wrap) cornerBoard(b,p,board);
    else sign(b, w, board);
  }
  if (w.canopy) {
    const [a, c, y] = w.canopy;
    b.slab(o, tx, tz, a, c, y, y + 0.25, 0.04, 1.32, steel, trim);
    b.slab(o, tx, tz, a, c, y + 0.065, y + 0.3, 1.29, 1.36, white, trim);
    for (let u = a + 0.5; u < c; u += 1.56) {
      b.bar([at(p, u, y + 0.19, 1.21), at(p, u, y + 1.28, 0.04)], 0.023, steel, 5);
      b.slab(o, tx, tz, u - 0.145, u + 0.145, y - 0.03, y, 0.82, 1.06, lamp(0xffedca, 0.72), trim);
    }
  }
}
