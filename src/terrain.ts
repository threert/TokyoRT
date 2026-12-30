// Each marked sample has two heights. They preserve a steep break such as
// a retaining wall, instead of turning the whole grid cell into a slope.
export const stepsTag = 0x31505453;
export function stepHeight(y: number, step: number, m: number, lo: number, hi: number): number {
  if (m < 1e-6) return y;
  lo /= m; hi /= m;
  const u = Math.min(1, Math.max(0, (y - lo) / (hi - lo)));
  const width = Math.min(1, Math.max(0.09, (hi - lo) / (step * 3.2)));
  const s = Math.min(1, Math.max(0, (u - 0.5) / width + 0.5));
  return y + (lo + (hi - lo) * s - y) * Math.min(1, m * 1.6);
}

function count(x: number) {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}
export class Steps {
  readonly table: Uint32Array;
  readonly levels: Float32Array;
  constructor(terrain: ArrayBuffer, samples: number) {
    const groups = Math.ceil(samples / 32), start = samples * 4, tag = new Uint32Array(terrain, start, 2);
    if (tag[0] !== stepsTag || tag[1] !== groups) throw new Error("Invalid terrain steps");
    this.table = new Uint32Array(terrain, start + 8, groups * 2);
    this.levels = new Float32Array(terrain, start + 8 + this.table.byteLength);
    let n = 0;
    for (let i = 0; i < this.table.length; i += 2) {
      if (this.table[i + 1] !== n) throw new Error("Damaged step table");
      n += count(this.table[i]);
    }
    if (this.levels.length !== 2 * n) throw new Error("Missing step heights");
  }
  private index(k: number): number {
    const i = (k >>> 5) * 2, mask = this.table[i], bit = 1 << (k & 31);
    return (mask & bit) ? (this.table[i + 1] + count(mask & (bit - 1))) * 2 : -1;
  }
  height(k: number, w: number, f: number, g: number, y: number, step: number) {
    let m = 0, lo = 0, hi = 0;
    for (let j = 0; j < 4; j++) {
      const i = this.index(k + (j & 1) + (j & 2 ? w : 0));
      if (i < 0) continue;
      const weight = (j & 1 ? f : 1 - f) * (j & 2 ? g : 1 - g);
      m += weight; lo += this.levels[i] * weight; hi += this.levels[i + 1] * weight;
    }
    return stepHeight(y, step, m, lo, hi);
  }
}
