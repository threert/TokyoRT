import { focusZones, grid, zoneCenter } from "../../src/zones.ts";
import { key, split } from "./cache.ts";
import type { Frontages } from "./frontages.ts";
import { block } from "./coverage.ts";

/** A mapped tile has 8 × 8 blocks. A full block beyond its border
 *  covers the 72 m neighborhood even at a corner. */
export function zoneBlocks(ids: string[], border = true, fronts?: Frontages) {
  const cells = new Set<string>(), pad = border ? 1 : 0, radius = grid.size / block / 2;
  for (const id of ids) {
    const { x, z } = zoneCenter(id);
    for (let i = -radius - pad; i < radius + pad; i++)
      for (let j = -radius - pad; j < radius + pad; j++) cells.add(key(x / block + i, z / block + j));
  }
  if (border && fronts) fronts.includeOwners(zoneBlocks(ids,false),cells);
  return cells;
}

/** Stop at the byte limit in a compact shape. Every complete ring has
 *  the same center and the first new block touches the preceding ring. */
export function coreOrder(side: number, possible: Set<string>, fronts?: Frontages) {
  const candidates = zoneBlocks(focusZones(side), true, fronts);
  const ranks = [];
  for (const id of candidates) {
    if (!possible.has(id)) continue;
    const [a, b] = split(id);
    const x = a + 0.5 - grid.x / block, z = b + 0.5 - grid.z / block;
    // Prefer the middle of each edge to a diagonal corner.
    ranks.push({ id, radius: Math.max(Math.abs(x), Math.abs(z)), distance: x * x + z * z });
  }
  return ranks.sort((a, b) => a.radius - b.radius || a.distance - b.distance).map(r => r.id);
}
