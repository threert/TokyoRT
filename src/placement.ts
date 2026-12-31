/** The shared cell record. Position, yaw and scale are floats. The last
 * twelve bytes hold tint, piece index, seed and the two ground slopes. */
export const PLACED_BYTES = 40;
export type Placements = { placed: DataView; pieces: readonly string[] };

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
export function barriers({ placed: v, pieces }: Placements, ox: number, oz: number,
  ground: (x: number, z: number) => number,
  line: (x0: number, z0: number, x1: number, z1: number, radius: number) => void) {
  for (let i = 0; i < v.byteLength; i += PLACED_BYTES) {
    const name = pieces[v.getUint16(i + 32, true)];
    if (!name) throw new Error("Unknown street piece");
    const shape = name.startsWith("tree.") ? trunk : name.startsWith("prop.aboard") ? board : fixtures[name];
    if (!shape) continue;
    const x = ox + v.getFloat32(i, true), z = oz + v.getFloat32(i + 8, true);
    const base = v.getFloat32(i + 4, true) - ground(x, z);
    if (name === "glass.pane") {
      const half = Math.abs(v.getFloat32(i + 20, true)) / 2;
      if (base - half > 1.6 || base + half < 0.45) continue;
    } else if (base > 1.6 || base < -1.6) continue;
    const turn = v.getFloat32(i + 12, true), sx = Math.abs(v.getFloat32(i + 16, true));
    const dx = shape[0] * sx * Math.cos(turn), dz = -shape[0] * sx * Math.sin(turn);
    line(x - dx, z - dz, x + dx, z + dz, Math.min(0.5, shape[1] * sx));
  }
}
