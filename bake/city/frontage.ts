// Parts attached to a bay. Measurements are in metres along, above and
// perpendicular to its wall. They go into the wall mesh and its ray shell.
import { look, type Builder, type Look, type V3 } from "./build.ts";
import { Dice } from "./data.ts";
import type { Facet, Volume } from "./mass.ts";
import type { Trade } from "./interior.ts";
import { layer } from "../layers.ts";

const gasket = { ...look(0x292925, layer.paint, 0.83), cavity: 115 };
const rail = look(0x8e918f, layer.metal, 0.46, 0.68);
const lens = look(0x182129, layer.paint, 0.23);
const stone = look(0x76726a, layer.granite, 0.72);
const shade = look(0x403b35, layer.metal, 0.67, 0.42);

/** Reserve the ground floor of a street-facing lift or staircase for its
 *  lobby, before the surrounding building assigns tenant windows and stock. */
export function lobbyFront(role: Volume["role"], ground: boolean, f: Pick<Facet, "w" | "street">) {
  return role === "core" && ground && f.street > 0.5 && f.w > 1.9;
}

/** Align the parent wall to the footprint of a projecting stair tower.
 *  Otherwise a single quad can span both sides of the glass lobby. */
export function splitCovers(f: Pick<Facet,"w"|"y1"|"covered">, bottom: number, us: number[], ys: number[]) {
  for (const [a,b,y,Y] of f.covered) {
    if (b <= 0 || a >= f.w || Y <= bottom || y >= f.y1) continue;
    us.push(Math.max(0,a), Math.min(f.w,b));
    ys.push(Math.max(bottom,y), Math.min(f.y1,Y));
  }
}

type Bay = { left: number; right: number; top: number; door: number; width: number;
  trade: Trade; shutter: boolean; awning: boolean; frame: number; busy: number; sliding?:boolean; inset?:boolean };

export function shopFittings(b: Builder, f: Facet, base: V3, s: Bay) {
  const { left: a, right: e, top, door: u, width: w } = s;
  if (e-a < 0.9 || top < 2) return;
  const d = new Dice(f.x, f.z, base[1], a, 557);
  const jamb = look(s.frame, layer.metal, 0.52, 0.43);
  const box = (x: number, X: number, y: number, Y: number, z: number, Z: number, m: Look, bevel = 0) => {
    if (X-x > 0.003 && Y-y > 0.003 && Z-z > 0.003)
      b.slab(base, f.tx, f.tz, x, X, y, Y, z, Z, m, { bevel, skip: "b" });
  };
  if (s.shutter) {
    // Guides and a sacrificial bottom rail for a rolling shutter.
    for (const edge of [a+0.052, e-0.052])
      box(edge-0.052,edge+0.052,0.055,top+0.03,-0.09,0.082,rail,0.006);
    box(a+0.104,e-0.104,0.045,0.14,0.01,0.067,shade);
    return;
  }
  const automatic = s.sliding ?? (w > 1.4);
  const lip = s.trade === "food" ? 0.13 : 0.075;
  // A glazing channel returns into the recess. Keep the middle open to
  // the shop and the entrance flush with the sill.
  for (const [x,X] of [[a, u], [u+w, e]]) {
    if (X-x < 0.32) continue;
    const up = d.pick([0.105,0.145,0.19]);
    box(x,X,0.047,up,-0.22,0.025,jamb,0.005);
    box(x,X,up,up+0.027,-0.195,lip,rail,0.004);
    box(x,X,up-0.042,up,-0.06,lip-0.021,gasket);
  }
  if (w > 0 && u >= a && u+w <= e+1e-5) {
    const end = u+w, mid = u+w/2;
    // Scuffed track and rubber weather strip. Repeated passage shortens
    // the rough section of the threshold.
    const wear = Math.min(1, s.busy*0.72 + (automatic ? 0.28 : 0.04));
    if(!s.inset){
      box(u+0.02,end-0.02,0.036,0.055,-0.19,0.045,stone);
      box(u+0.04,end-0.04,0.055,0.064,-0.13,-0.055,gasket);
      const span = w * (0.23+wear*0.18);
      box(mid-span,mid+span,0.064,0.069,-0.116,-0.07,look(0x9c9991,layer.metal,0.48-0.22*wear,0.68));
    }
    if (automatic) {
      // The sliding door carries a drive housing and a presence sensor.
      const y = top * 0.815;
      box(u+0.015,end-0.015,y,y+0.146,-0.2,-0.039,jamb,0.008);
      box(mid-0.131,mid+0.131,y+0.021,y+0.116,-0.05,0.021,gasket,0.01);
      box(mid-0.087,mid+0.087,y+0.029,y+0.072,0.018,0.032,lens);
    }
  }
  // Separate the shade of a head flashing from the band that carries
  // the shop name. A cloth awning already keeps the rain off the window.
  if (s.awning) {
    for (const x of [a+0.13,e-0.13]) {
      box(x-0.04,x+0.04,top-0.45,top-0.22,-0.035,0.12,shade);
      box(x-0.021,x+0.021,top-0.446,top-0.408,0.1,0.86,jamb);
    }
  } else if (top >= 2.24 && f.gap > 1 && e-a > 1.75) {
    const z = s.trade === "food" ? 0.32 : d.range(0.13,0.24);
    box(a+0.025,e-0.025,top-0.012,top+0.067,-0.18,z,jamb,0.006);
    box(a+0.026,e-0.026,top-0.049,top-0.011,z-0.029,z,rail);
  }
}

/** Covers on an exposed panel joint where floor slabs meet the cladding.
 *  A folded edge shadows the seal. No equipment on windows or signage. */
export function dripEdges(b: Builder, f: Facet, levels: number[], a: number, c: number, y0: number, y1: number, wall: Look) {
  if (c-a < 2.5 || y1-y0 < 2.2 || f.curved || f.gap < 1.5) return;
  const metal: Look = { ...rail, tint: wall.tint.map(v => Math.round(v*0.78)) as Look["tint"] };
  const x = a + 0.09, end = c - 0.09, base: V3 = [f.x,0,f.z];
  for (const y of levels) if (y > y0+0.25 && y < y1-0.25 && y < levels[0]+19) {
    b.slab(base,f.tx,f.tz,x,end,y-0.05,y+0.042,-0.011,0.115,metal,{ skip:"b", bevel:0.005 });
    b.slab(base,f.tx,f.tz,x,end,y-0.103,y-0.049,0.087,0.115,shade,{ bevel:0 });
    // End caps and supports at expansion joints, spaced by the panel span.
    const bays = Math.max(1, Math.ceil((end-x)/2.8));
    for (let i=0; i<=bays; i++) {
      const u = x+(end-x)*i/bays;
      b.slab(base,f.tx,f.tz,u-0.044,u+0.044,y-0.17,y-0.049,-0.013,0.078,metal,{ bevel:0, skip:"bt" });
    }
  }
}
