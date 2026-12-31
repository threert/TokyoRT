// A building belongs to its centre cell. Its shopfront, on the other hand,
// can be right beside the visitor in the next cell. Resolve this at bake time.
import { buildVirtualMesh, ready, type Built } from "@threert/three/virtual/build";
import { Builder } from "../bake/city/build.ts";
import { building, distant } from "../bake/city/building.ts";
import { CELL, type City } from "../bake/city/data.ts";
import { ground } from "../bake/city/ground.ts";
import { prop } from "../bake/city/street.ts";
import { signs } from "../bake/city/signs.ts";
import type { Bounds } from "@threert/three/preview";
import type { Place } from "../src/preview/data.ts";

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

export type Neighbours = { x: number; z: number; built: Built; placed: Builder["placed"] };
export async function surroundings(city: City, p: Place) {
  await ready;
  const [x0, z0, x1, z1] = p.cells, [x, z] = p.view, outlines: number[] = [];
  const inside = (u: number, v: number) => u >= x0 * CELL && u < (x1 + 1) * CELL && v >= z0 * CELL && v < (z1 + 1) * CELL;
  const near = new Builder(x, z), next = new Builder(x, z);
  for (const tile of city.around(x, z, x, z, 780)) for (const b of tile.buildings) {
    if (inside(b.x, b.z) || b.height < 2 || Math.hypot(b.x - x, b.z - z) > Math.min(760, 250 + b.height * 7)) continue;
    let gap = separation(p.walk, b.x, b.z);
    for (const [r] of b.polygons) gap = Math.min(gap, wallDistance(p.walk, r));
    if (gap < 5) {
      building(near, city, b);
    } else if (gap < 92 || (gap < 160 && b.height > 0.85 * gap)) {
      // The same storeys, parapets, materials and night windows as the full
      // city, with real projecting frames on the most visible elevations.
      distant(next, city, b, gap < 45 || b.height > 54);
    } else {
      for (const [r] of b.polygons) {
        const points: number[] = [];
        for (let i = 0; i < r.length; i += 2) {
          const u = Math.round((r[i] - x) * 10), v = Math.round((r[i + 1] - z) * 10);
          if (i && Math.hypot(u - points.at(-2)!, v - points.at(-1)!) < 9) continue;
          points.push(u, v);
        }
        if (points.length >= 6) outlines.push(points.length / 2, Math.round(b.base * 10), Math.round((b.base + b.height) * 10), ...points);
      }
    }
  }
  // At eye level a street should continue behind the boundary. Keep
  // pavement, real lane markings and tall street furniture in the first ring.
  const trees = new Builder(x, z);
  for (const t of city.around(x0 * CELL, z0 * CELL, (x1 + 1) * CELL, (z1 + 1) * CELL, CELL)) for (const q of t.props) {
    if (inside(q.x, q.z) || separation(p.walk, q.x, q.z) > CELL) continue;
    if (q.kind === 0 || q.kind === 1 || q.kind === 2 || q.kind === 4) prop(trees, city, q);
  }
  for (const v of trees.placed) if (/^(?:tree|leaf|road|lamp)\./.test(v.piece)) next.placed.push(v);
  for (let i = x0 - 1; i <= x1 + 1; i++) for (let j = z0 - 1; j <= z1 + 1; j++) {
    if (inside(i * CELL, j * CELL)) continue;
    ground(next, city, [i * CELL, j * CELL]);
    signs(near, city, i * CELL, j * CELL, s => {
      const d = separation(p.walk, s.x, s.z);
      return d < 24 || Math.max(s.w, s.h) > d * 0.06;
    });
  }
  const extra: Neighbours[] = [];
  if (next.idx.length) {
    const built = buildVirtualMesh(next.mesh(), { name: "facades", levels: 0 });
    extra.push({ x, z, built, placed: next.placed });
  }
  if (near.idx.length) {
    const built = buildVirtualMesh(near.mesh(), { name: "fronts", weights: { normal: 0.01, surf: 0.12, paint: 0.09, uv: 0.02 } });
    extra.push({ x, z, built, placed: near.placed });
  }
  return { shells: new Int16Array(outlines), extra };
}
