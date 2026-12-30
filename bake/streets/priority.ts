import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { storeyed, type Building, type Tile } from "../city/data.ts";
import { decodeTile } from "../city/tileformat.js";
import { recipeAt } from "./install.ts";
import { cellsOf, key, type StreetCache } from "./cache.ts";
import { block, neighbors, type Segment } from "./coverage.ts";
import { requirements } from "./selection.ts";
import { blocks } from "./package.ts";

/** An intersection needs several blocks. Credit the last block with the street
 *  length that it makes complete. Give partial credit to the previous blocks
 *  so the frontier can cross a road that runs along a block boundary.
 *  Group nearby pieces with identical requirements before indexing them. */
export function gains(segments: Segment[], possible: Set<string>, chosen: Set<string>) {
  type Group = { ids: string[]; needed: number; length: number };
  const index = new Map<string, Group[]>(), values = new Map<string, number>();
  const weights = Array.from({ length: 10 }, (_, i) => 0.30 ** i);
  for (const group of requirements(segments, possible, chosen)) {
    const g = { ...group, needed: group.ids.length };
    for (const id of g.ids) {
      const a = index.get(id);
      if (a) a.push(g); else index.set(id, [g]);
      values.set(id, (values.get(id) ?? 0) + weights[g.needed - 1] * g.length);
    }
  }
  return {
    values,
    add(id: string) {
      if (!chosen.has(id)) throw new Error("Mark the block as chosen first");
      for (const g of index.get(id) ?? []) if (--g.needed > 0) {
        const extra = (weights[g.needed-1] - weights[g.needed]) * g.length;
        for (const k of g.ids) if (!chosen.has(k)) values.set(k, values.get(k)! + extra);
      }
      values.delete(id); index.delete(id);
    },
  };
}

/** Use the same owner as the cell builder. Faces continue up the building.
 *  Most doors, signs and shop details occupy its first few storeys. */
export function buildingCost(b: Building) {
  let x = 0, z = 0, count = 0, perimeter = 0;
  for (const [r] of b.polygons) {
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      x += r[i]; z += r[i + 1]; count++;
      perimeter += Math.hypot(r[i] - r[j], r[i + 1] - r[j + 1]);
    }
  }
  if (!count) return;
  const height = Math.max(1, storeyed(b)), front = Math.min(200, perimeter) * Math.min(15, height);
  const id = key(Math.floor(x / count / block), Math.floor(z / count / block));
  return { id, perimeter, front, corners: count * Math.sqrt(height) };
}

/** Read the survey once for a warm-up. Keep a row of numbers per block
 *  across refits and release each tile before decoding the next one. */
export function costInputs(dir: string, lengths: Map<string, number>) {
  const features = new Map<string, number[]>();
  blocks(dir, (id, b) => {
    features.set(id, [1, b.rays.bytes / 1e5, b.mesh.bytes / 1e6, (b.leaves?.bytes ?? 0) / 1e6,
      (lengths.get(id) ?? 0) / 500, 0, 0, 0]);
  });
  for (const area of recipeAt(dir).areas) {
    const folder = join(dir, "tiles", area);
    for (const file of readdirSync(folder)) if (/^t_-?\d+_-?\d+\.bin$/.test(file)) {
      const data = readFileSync(join(folder, file));
      const tile = decodeTile(data.buffer.slice(data.byteOffset, data.byteOffset + data.length)) as unknown as Tile;
      for (const b of tile.buildings) {
        const q = buildingCost(b);
        if (!q) continue;
        const x = features.get(q.id);
        if (!x) continue;
        x[5] += q.perimeter / 2200;
        x[6] += q.front / 25000;
        x[7] += q.corners / 900;
      }
    }
  }
  return features;
}

/** Fit nonnegative coefficients to compressed MB per complete block.
 *  These prices guide the planner. The writer charges the actual bytes. */
export function costs(features: Map<string, number[]>, cache: StreetCache) {
  const observed: { x: number[]; y: number }[] = [], actual = new Map<string, number>();
  for (const [id, x] of features) {
    if (!cache.complete(id)) continue;
    const y = cellsOf(id).reduce((s, k) => s + cache.entries.get(k)!.size, 0) / 1e6;
    actual.set(id, y); observed.push({ x, y });
  }
  const w = [12, 2, 0, 0, 3, 14, 16, 4];
  const predict = (x: number[]) => x.reduce((n, v, k) => n + w[k] * v, 0);
  if (observed.length >= 32) for (let t = 0; t < 40; t++) for (let i = 0; i < w.length; i++) {
    let error = 0, norm = 0;
    for (const { x, y } of observed) {
      error += x[i] * (y - predict(x)); norm += x[i] * x[i];
    }
    if (norm) w[i] = Math.max(0, (w[i] + error / norm) / 1.01);
  }
  const estimates = new Map<string, number>();
  for (const [id, x] of features) estimates.set(id, Math.max(6, predict(x)));
  return { actual, estimates };
}

/** After the connected walking route, choose the next block on the perimeter
 *  by metres of 72 m coverage per expected MB. Keep a smaller incentive for
 *  streets on the edge. A few measured neighbors correct local cost estimates. */
export function* expand(possible: Set<string>, chosen: Set<string>, lengths: Map<string, number>, segments: Segment[],
    estimated: Map<string, number>, measured: (id: string) => number | undefined, separate = false) {
  const priority = gains(segments, possible, chosen), frontier = new Map<string, string[]>();
  const border = (id: string) => {
    for (const b of neighbors(id)) if (possible.has(b) && !chosen.has(b)) {
      const around = frontier.get(b);
      if (around) around.push(id); else frontier.set(b, [id]);
    }
  };
  for (const id of chosen) border(id);
  const prices = new Map<string, number>();
  function price(id: string) {
    const saved = prices.get(id);
    if (saved !== undefined) return saved;
    const mb = measured(id);
    if (mb !== undefined) prices.set(id, mb);
    return mb ?? estimated.get(id) ?? 45;
  }
  while (frontier.size || (separate && chosen.size < possible.size)) {
    // A selection can include several disconnected neighborhoods. Start
    // each one with its most valuable block after the previous one closes.
    if (!frontier.size) {
      let first = "", best = -Infinity;
      for (const id of possible) if (!chosen.has(id)) {
        const score = ((priority.values.get(id) ?? 0) + (lengths.get(id) ?? 0)) / price(id);
        if (score > best) { first = id; best = score; }
      }
      if (!first) return;
      frontier.set(first, []);
    }
    let best = "", score = -1;
    for (const [id, around] of frontier) {
      let sum = 0;
      for (const k of around) sum += price(k);
      const n = around.length, local = n ? sum / n : price(id);
      const cost = 0.8 * price(id) + 0.2 * local;
      const value = (priority.values.get(id) ?? 0) + 0.12 * (lengths.get(id) ?? 0) + 2 * n * n;
      const s = value / Math.max(6, cost);
      if (s > score || (s === score && id < best)) { best = id; score = s; }
    }
    if (!best) return;
    frontier.delete(best); chosen.add(best);
    priority.add(best); border(best);
    yield best;
  }
}
