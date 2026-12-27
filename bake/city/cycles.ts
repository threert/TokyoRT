// Bicycles as people leave them: of several kinds, each as its owner let go of it, closer here and further apart there.
import type { Builder } from "./build.ts";
import type { Dice } from "./data.ts";

const SILVER = 0xb8bcbe, PAINTS = [[30, SILVER], [22, 0x1b1d1f], [12, 0xd8d5cc], [9, 0x26406a], [7, 0x6f1d22], [7, 0xcbbf9d], [5, 0x3d4a42], [4, 0x7f9aa0], [3, 0x7a4b2c], [1, 0xb0561f]] as const;
const KINDS = [[34, "prop.bicycle"], [27, "prop.bicycle2"], [8, "prop.bicycle3"], [8, "prop.bicycle4"], [17, "prop.bicycle5"], [6, "prop.bicycle6"]] as const;
/** One bicycle, along `turn` or the other way round. */
export function cycle(b: Builder, d: Dice, x: number, y: number, z: number, turn: number, loose = 0.1) { b.put(d.weigh(KINDS), x, y, z, turn + d.range(-loose, loose), { tint: d.weigh(PAINTS) }); }
/** A row of them, `long` metres to both sides of a place, each across it: its front to one side, now and then to the other; all a
 *  little aslant where there is little room. `free` says whether one can stand at a place. Some rows are full, some nearly empty. */
export function row(b: Builder, d: Dice, x: number, y: number, z: number, turn: number, long: number, free: (x: number, z: number) => boolean = () => true) {
  const c = Math.cos(turn), s = Math.sin(turn), full = d.pick([1, 0.92, 0.8, 0.62, 0.4]), slant = d.chance(0.4) ? d.range(-0.55, 0.55) : d.range(-0.08, 0.08), way = d.chance(0.5) ? 0 : Math.PI; let fell = false;
  for (let u = -long + d.range(0, 0.25); u < long;) {
    const back = d.range(-0.13, 0.13), px = x + c * u + s * back, pz = z - s * u + c * back;
    if (d.chance(full) && free(px, pz)) {
      // One that fell takes the room of two, and leans on the next.
      if (!fell && d.chance(0.025)) { b.put("prop.bicycle7", px, y, pz, turn + Math.PI / 2 + way + d.range(-0.3, 0.3), { tint: d.weigh(PAINTS) }); fell = true; u += 0.85; continue; }
      cycle(b, d, px, y, pz, turn + Math.PI / 2 + slant + (d.chance(0.14) ? Math.PI - way : way), 0.13);
      u += d.chance(0.22) ? d.range(0.27, 0.36) : d.range(0.38, 0.62);
    } else u += d.range(0.4, 0.9);
  }
}
