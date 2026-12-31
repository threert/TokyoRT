// Preview selection math is independent of the city bake, fonts and model assets.
import type { Bounds } from "@threert/three/preview";

export const separation = (bounds: Bounds, x: number, z: number) =>
  Math.hypot(Math.max(0, bounds[0] - x, x - bounds[2]), Math.max(0, bounds[1] - z, z - bounds[3]));

/** Distance from the playable rectangle to a footprint, including long walls
 * whose corners are both out of reach. A slightly generous test at corners
 * keeps the whole building when a wall crosses the radius. */
export function wallDistance(walk: Bounds, ring: ArrayLike<number>) {
  let best = Infinity;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const x = ring[j], z = ring[j + 1], u = ring[i], v = ring[i + 1];
    best = Math.min(best, separation(walk, x, z));
    if (x !== u) for (const k of [walk[0], walk[2]]) {
      const t = (k - x) / (u - x);
      if (0 < t && t < 1) best = Math.min(best, separation(walk, k, z + (v - z) * t));
    }
    if (z !== v) for (const k of [walk[1], walk[3]]) {
      const t = (k - z) / (v - z);
      if (0 < t && t < 1) best = Math.min(best, separation(walk, x + (u - x) * t, k));
    }
    const l = Math.max(1e-12, (u - x) ** 2 + (v - z) ** 2);
    for (const a of [walk[0], walk[2]]) for (const b of [walk[1], walk[3]]) {
      const t = ((a - x) * (u - x) + (b - z) * (v - z)) / l;
      if (0 < t && t < 1) best = Math.min(best, Math.hypot(a - x - (u - x) * t, b - z - (v - z) * t));
    }
    if (!best) break;
  }
  return best;
}
