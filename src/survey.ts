/** A city can span several surveys with independent sample origins. Offsets
 * count samples, not bytes, so a legacy 16-bit grid can also be read. */
export type Terrain = {
  x0: number; z0: number; step: number; w: number; h: number;
  min: number; max: number; offset?: number;
};

export function terrainSamples(raw: { terrain: Terrain; terrains?: Terrain[] }) {
  const sections = raw.terrains ?? [raw.terrain];
  let n = 0;
  if (!sections.length) throw new Error("Empty terrain index");
  for (const grid of sections) {
    if ((grid.offset ?? 0) !== n || !Number.isSafeInteger(grid.w) || !Number.isSafeInteger(grid.h) ||
        grid.w < 2 || grid.h < 2 || !Number.isFinite(grid.step) || grid.step <= 0) throw new Error("Invalid terrain index");
    n += grid.w * grid.h;
  }
  return n;
}

/** Use the same tie break as the baker at an overlap or a gap. */
export function terrainAt(grids: Terrain[], x: number, z: number) {
  let best = grids[0], distance = Infinity;
  for (const grid of grids) {
    if (x >= grid.x0 && x <= grid.x0 + grid.step * (grid.w - 1) &&
        z >= grid.z0 && z <= grid.z0 + grid.step * (grid.h - 1)) return grid;
    const dx = Math.max(0, grid.x0 - x, x - grid.x0 - grid.step * (grid.w - 1));
    const dz = Math.max(0, grid.z0 - z, z - grid.z0 - grid.step * (grid.h - 1));
    const d = dx * dx + dz * dz;
    if (d < distance) { distance = d; best = grid; }
  }
  return best;
}

/** Low and high ledges used by the mesh baker. Most samples have neither.
 * Store only the exceptions as (sample index, low, high) triples. */
export function packGrades(grids: Float32Array[]) {
  let count = 0;
  for (const q of grids) for (let i = 0; i < q.length; i += 2) if (Number.isFinite(q[i])) count++;
  const data = new Float32Array(count * 3), ids = new Uint32Array(data.buffer);
  let n = 0, offset = 0;
  for (const q of grids) {
    for (let i = 0; i < q.length; i += 2) if (Number.isFinite(q[i])) {
      ids[n++] = offset + i / 2;
      data[n++] = q[i];
      data[n++] = q[i + 1];
    }
    offset += q.length / 2;
  }
  return new Uint8Array(data.buffer);
}

export class Grades {
  private readonly id: Uint32Array;
  private readonly values: Float32Array;
  private readonly start: Uint32Array;
  constructor(data: ArrayBuffer, cells: number) {
    if (data.byteLength % 12) throw new Error("Incomplete terrain grades");
    this.id = new Uint32Array(data);
    this.values = new Float32Array(data);
    // Index runs of 32 samples. Empty runs require no search.
    this.start = new Uint32Array(Math.ceil(cells / 32) + 1);
    for (let i = 0; i < this.id.length; i += 3) {
      const k = this.id[i], lo = this.values[i + 1], hi = this.values[i + 2];
      if (k >= cells || (i && this.id[i - 3] >= k) || !Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo)
        throw new Error("Invalid terrain grades");
      this.start[(k >>> 5) + 1] += 3;
    }
    for (let i = 1; i < this.start.length; i++) this.start[i] += this.start[i - 1];
  }
  /** Match the transition between ledges in City.ground, including at grid seams. */
  height(y: number, grid: Terrain, k: number, f: number, g: number) {
    let mass = 0, lo = 0, hi = 0;
    for (let n = 0; n < 4; n++) {
      const at = k + (n & 1) + (n > 1 ? grid.w : 0), bucket = at >>> 5;
      for (let j = this.start[bucket]; j < this.start[bucket + 1]; j += 3) {
        if (this.id[j] > at) break;
        if (this.id[j] !== at) continue;
        const weight = (n & 1 ? f : 1 - f) * (n > 1 ? g : 1 - g);
        mass += weight;
        lo += weight * this.values[j + 1];
        hi += weight * this.values[j + 2];
        break;
      }
    }
    if (mass < 1e-6) return y;
    lo /= mass; hi /= mass;
    const u = Math.min(1, Math.max(0, (y - lo) / (hi - lo)));
    const width = Math.min(1, Math.max(0.09, (hi - lo) / (grid.step * 3.2)));
    const t = Math.min(1, Math.max(0, (u - 0.5) / width + 0.5));
    return y + (lo + (hi - lo) * t - y) * Math.min(1, mass * 1.6);
  }
}

/** Each metre is blocked, a pavement, a shared lane or a crossing. Retain
 * two bits per metre even in memory. No unpacked city-sized copy is needed. */
export function packWalk(map: Uint8Array) {
  const bytes = new Uint8Array(Math.ceil(map.length / 4));
  for (let i = 0; i < map.length; i++) {
    const value = map[i];
    if (value > 3) throw new Error("Unknown pavement kind " + value);
    bytes[i >> 2] |= value << ((i & 3) * 2);
  }
  return bytes;
}
