/** The shared cell record. Position, yaw and scale are floats. The last
 * twelve bytes hold tint, piece index, seed and the two ground slopes. */
export const PLACED_BYTES = 40;
type Box = { center: readonly number[]; size: readonly number[] };
export type Placements = { placed: DataView; pieces: readonly string[]; boxes?: readonly (Box | undefined)[] };

/** Match the shape actually drawn. A preview can share a van across several
 * parking spaces, and the smallest native pools can share a body too. */
export function streetBoxes(pieces: readonly string[], kit: readonly (Box & { name: string })[], remap?: readonly number[]) {
  const models = new Map(kit.map(m => [m.name, m]));
  return pieces.map((_, i) => {
    const name = pieces[remap?.[i] ?? i];
    return name === "shop.case" || (name.startsWith("car.") && name !== "car.lamp") ? models.get(name) : undefined;
  });
}

/** The two vectors read by the road material under each vehicle. */
export type Contact = [number, number, number, number, number, number, number, number];
export function parkedContact(box: Box, m: ArrayLike<number>): Contact {
  const sx = Math.hypot(m[0], m[2]) || 1, sz = Math.hypot(m[8], m[10]);
  return [
    m[12] + m[0] * box.center[0] + m[8] * box.center[2],
    m[14] + m[2] * box.center[0] + m[10] * box.center[2],
    m[0] / sx, m[2] / sx, box.size[0] * sx / 2, box.size[2] * sz / 2, m[13], 1
  ];
}

// Half length along local X, then radius in metres. Keep the canopy, the
// head of each signal and items above the shopfront clear of the walk.
const fixtures: Record<string, readonly [number, number]> = {
  "glass.pane": [0.5, 0], "shop.pane": [0.8, 0.045], "door.auto": [1, 0.05],
  "road.light": [0, 0.09], "road.lamp": [0, 0.08], "road.pole": [0, 0.16],
  "road.signal": [0, 0.1], "road.pedsignal": [0, 0.075], "road.post": [0, 0.03],
  "prop.hydrant": [0, 0.045], "prop.busstop": [0, 0.055], "prop.standsign": [0.15, 0.13],
  "prop.vending": [0.21, 0.36], "prop.phone": [0, 0.5], "prop.postbox": [0.06, 0.22]
};
const trunk = [0, 0.19] as const, board = [0.14, 0.16] as const;

/** Windows are instanced transparent quads, absent from the solid mesh.
 * Their origin is the centre of the pane. Other parts stand on their base.
 * Use the same local X axis as stood() in both the native and Web renderers. */
export function barriers({ placed: v, pieces, boxes }: Placements, ox: number, oz: number,
  ground: (x: number, z: number) => number,
  line: (x0: number, z0: number, x1: number, z1: number, radius: number) => void) {
  for (let i = 0; i < v.byteLength; i += PLACED_BYTES) {
    const id = v.getUint16(i + 32, true), name = pieces[id], box = boxes?.[id];
    if (!name) throw new Error("Unknown street piece");
    const shape = name.startsWith("tree.") ? trunk : name.startsWith("prop.aboard") ? board : fixtures[name];
    if (!shape && !box) continue;
    const x = ox + v.getFloat32(i, true), z = oz + v.getFloat32(i + 8, true);
    const base = v.getFloat32(i + 4, true) - ground(x, z);
    if (box) {
      const sx = v.getFloat32(i + 16, true), sy = v.getFloat32(i + 20, true), sz = v.getFloat32(i + 24, true);
      const mid = base + box.center[1] * sy, h = box.size[1] * Math.abs(sy) / 2;
      if (mid - h > 1.6 || mid + h < 0.45) continue;
      const turn = v.getFloat32(i + 12, true), c = Math.cos(turn), s = Math.sin(turn);
      const cx = x + box.center[0] * sx * c + box.center[2] * sz * s;
      const cz = z - box.center[0] * sx * s + box.center[2] * sz * c;
      const a = box.size[0] * sx / 2, b = box.size[2] * sz / 2;
      const dx = a * c, dz = -a * s, rx = b * s, rz = b * c;
      for (const sign of [-1, 1]) {
        const u = cx + sign * rx, w = cz + sign * rz, p = cx + sign * dx, q = cz + sign * dz;
        line(u - dx, w - dz, u + dx, w + dz, 0);
        line(p - rx, q - rz, p + rx, q + rz, 0);
      }
      continue;
    }
    if (!shape) continue;
    if (name === "glass.pane") {
      const half = Math.abs(v.getFloat32(i + 20, true)) / 2;
      if (base - half > 1.6 || base + half < 0.45) continue;
    } else if (base > 1.6 || base < -1.6) continue;
    const turn = v.getFloat32(i + 12, true), sx = Math.abs(v.getFloat32(i + 16, true));
    const dx = shape[0] * sx * Math.cos(turn), dz = -shape[0] * sx * Math.sin(turn);
    line(x - dx, z - dz, x + dx, z + dz, Math.min(0.5, shape[1] * sx));
  }
}
