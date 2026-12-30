import { key, split } from "./cache.ts";
import { block } from "./coverage.ts";

const steps = [-1, 0, 1].flatMap(z => [-1, 0, 1].map(x => [x, z])).filter(([x, z]) => x || z);
const squareKm = (squareMetres: number) => +(squareMetres / 1e6).toFixed(6);

/** Count edge-connected areas. For a guard band, keep a 4 m square only
 *  if its entire interior is at least that far from every unbuilt block.
 *  Up to one block of clearance, only the eight neighbors matter. */
export function area(ready: Set<string>, clearance: 0 | 72 | 128 = 0) {
  const unit = clearance ? 4 : block, side = block / unit;
  const positions = [...ready].map(split);
  const index = new Map([...ready].map((b, i) => [b, i]));
  const size = side * side, grid = new Uint8Array(size * positions.length);
  const masks = new Map<number, Uint8Array>();
  const gap = (d: number, x: number) => d < 0 ? x : d > 0 ? block - x - unit : 0;
  const neighbors = new Int32Array(4 * positions.length).fill(-1);
  positions.forEach(([x, z], i) => {
    const neighbor = (u: number, v: number) => index.get(key(x + u, z + v)) ?? -1;
    neighbors.set([neighbor(-1, 0), neighbor(1, 0), neighbor(0, -1), neighbor(0, 1)], i * 4);
    if (!clearance) { grid[i] = 1; return; }
    const mask = steps.reduce((v, [u, w], bit) => neighbor(u, w) < 0 ? v | (1 << bit) : v, 0);
    let valid = masks.get(mask);
    if (!valid) {
      valid = new Uint8Array(size);
      const missing = steps.filter((_, k) => mask & (1 << k));
      for (let a = 0; a < side; a++) for (let b = 0; b < side; b++) {
        if (missing.every(([u, v]) => gap(u, a * unit) ** 2 + gap(v, b * unit) ** 2 >= clearance ** 2))
          valid[b * side + a] = 1;
      }
      masks.set(mask, valid);
    }
    grid.set(valid, i * size);
  });
  // Store only squares belonging to the installed blocks. The queue size
  // does not depend on the distance between two islands of coverage.
  const queue = new Int32Array(grid.length);
  let count = 0, biggest = 0, total = 0, end = 0;
  function visit(i: number) {
    if (i >= 0 && grid[i]) { grid[i] = 0; queue[end++] = i; }
  }
  for (let start = 0; start < grid.length; start++) if (grid[start]) {
    end = 0; visit(start);
    for (let k = 0; k < end; k++) {
      const i = queue[k], b = Math.floor(i / size) * 4, local = i % size, x = local % side;
      visit(x > 0 ? i - 1 : neighbors[b] * size + local + side - 1);
      visit(x + 1 < side ? i + 1 : neighbors[b+1] * size + local - side + 1);
      visit(local >= side ? i - side : neighbors[b+2] * size + local + size - side);
      visit(local < size - side ? i + side : neighbors[b+3] * size + local - size + side);
    }
    count++; total += end; biggest = Math.max(biggest, end);
  }
  return { km2: squareKm(total * unit ** 2), largestKm2: squareKm(biggest * unit ** 2), components: count };
}
export function areas(ready: Set<string>) {
  return { connected: area(ready), inside72: area(ready, 72), inside128: area(ready, 128) };
}
