import type { Placed } from "./build.ts";

type Patch = { x: number; y: number; z: number; c: number; s: number; half: number; reach: number; activity: number };
const bin = (x: number, z: number) => Math.floor(x / 3) * 65536 + Math.floor(z / 3), share = (v: number) => Math.min(1, Math.max(0, v));
/** Half the width of a door, how far out its path goes, and how much it is walked. */
const DOORS: Record<string, [half: number, reach: number, activity: number]> = { "door.auto": [1, 1.66, 1], "door.service": [0.46, 1.1, 0.69], "door.steel": [0.46, 1.1, 0.46] };
/** An awning keeps the rain off the paving below it, and lets it fall in a line at its lip. */
const AWNING = { half: 1, reach: 0.94 };

/** What doors and awnings do to the paving before them: `walked` 0 to 1 where feet polish it and carry the dirt away, `sheltered`
 *  where no rain falls, `drip` along the lip. Heights tell a door from one of another storey. Positions are in the frame of the mesh. */
export function thresholds(parts: readonly Pick<Placed, "piece" | "x" | "y" | "z" | "turn" | "sx" | "sz">[]) {
  const map = new Map<number, Patch[]>();
  for (const p of parts) {
    const door = DOORS[p.piece]; if (!door && p.piece !== "shop.awning") continue;
    const [half, reach, activity] = door ?? [AWNING.half, AWNING.reach * p.sz, 0], patch = { x: p.x, y: p.y, z: p.z, c: Math.cos(p.turn), s: Math.sin(p.turn), half: half * p.sx, reach, activity }, r = Math.hypot(patch.half + 0.3, reach + 0.3);
    for (let x = Math.floor((p.x - r) / 3); x <= Math.floor((p.x + r) / 3); x++) for (let z = Math.floor((p.z - r) / 3); z <= Math.floor((p.z + r) / 3); z++) { const k = x * 65536 + z, list = map.get(k); if (list) list.push(patch); else map.set(k, [patch]); }
  }
  return (x: number, y: number, z: number) => {
    let walked = 0, sheltered = 0, drip = 0;
    for (const p of map.get(bin(x, z)) ?? []) {
      const high = p.y - y; if (p.activity ? Math.abs(high) > 0.36 : high < 1.55 || high > 3.95) continue;
      const dx = x - p.x, dz = z - p.z, out = dx * p.s + dz * p.c, across = Math.abs(dx * p.c - dz * p.s); if (out < -0.08 || out > p.reach + 0.26 || across > p.half + 0.23) continue;
      const side = share((p.half + 0.15 - across) / (p.activity ? 0.48 : 0.24));
      if (p.activity) walked = Math.max(walked, side * p.activity * share((p.reach - out) / 0.97));
      else { sheltered = Math.max(sheltered, side * share((p.reach - out) / 0.38)); drip = Math.max(drip, side * share(1 - Math.abs(out - p.reach) / 0.23)); }
    }
    return { walked, sheltered, drip };
  };
}
