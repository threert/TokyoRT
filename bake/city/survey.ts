// Runs of equal half-metre samples. The generator only reads the raster after the car parks have been placed.
// A row has its own search interval, so a worker can look up any plot without expanding the city.
import type { Raster } from "./data.ts";
import { stepsTag } from "../../src/terrain.ts";

/** The Float32 grid followed by a bit and a rank per group of 32 samples,
 *  then pairs of unmodified Float32 levels in survey order. */
export function terrainData(heights: Float32Array, lands: Raster["lands"]) {
  const plain = new Uint8Array(heights.buffer, heights.byteOffset, heights.byteLength);
  let n = 0;
  if (!lands) return plain;
  for (const { steps } of lands) if (steps) {
    for (let k = 0; k < steps.length; k += 2) if (!Number.isNaN(steps[k])) n++;
  }
  if (!n) return plain;
  const groups = Math.ceil(heights.length / 32);
  const out = new Uint8Array(plain.length + 8 + groups * 8 + n * 8);
  out.set(plain);
  const table = new Uint32Array(out.buffer, plain.length, 2 + 2 * groups);
  const levels = new Float32Array(out.buffer, plain.length + table.byteLength);
  table[0] = stepsTag; table[1] = groups;
  let p = 0, i = 0;
  for (const { heights: grid, steps } of lands) {
    if (steps && steps.length !== grid.length * 2) throw new Error("Wrong terrain step count");
    for (let j = 0; j < grid.length; j++, p++) {
      const at = 2 + (p >>> 5) * 2;
      if (!(p & 31)) table[at + 1] = i / 2;
      if (!steps || Number.isNaN(steps[j * 2])) continue;
      table[at] |= 1 << (p & 31);
      levels[i++] = steps[j * 2]; levels[i++] = steps[j * 2 + 1];
    }
  }
  if (p !== heights.length || i !== 2 * n) throw new Error("Wrong terrain size");
  return out;
}

export function compact(r: Raster): Raster {
  if (r.rows) return r;
  const { w, h, ground: land, building: id, top: roof } = r;
  if (w < 1 || h < 1 || w * h > 0xffffffff || [land, id, roof].some(a => a.length !== w * h)) throw new Error("Invalid survey raster");
  const rows = new Uint32Array(h + 1);
  let n = 0;
  for (let j = 0; j < h; j++) {
    rows[j] = n++;
    for (let i = j * w + 1, end = i - 1 + w; i < end; i++)
      if (land[i] !== land[i - 1] || id[i] !== id[i - 1] || roof[i] !== roof[i - 1]) n++;
  }
  rows[h] = n;
  const ends = w <= 65535 ? new Uint16Array(n) : new Uint32Array(n);
  const ground = new Uint8Array(n), building = new Uint32Array(n), top = new Uint16Array(n);
  for (let j = 0; j < h; j++) {
    let k = rows[j];
    for (let x = 0, i = j * w; x < w; x++, i++) {
      if (x + 1 < w && land[i] === land[i + 1] && id[i] === id[i + 1] && roof[i] === roof[i + 1]) continue;
      ends[k] = x + 1; ground[k] = land[i]; building[k] = id[i]; top[k] = roof[i]; k++;
    }
  }
  return { ...r, ground, building, top, rows, ends };
}

export function sample(r: Raster, x: number, z: number) {
  const i = Math.floor((x - r.x0) / r.step), j = Math.floor((z - r.z0) / r.step);
  if (i < 0 || j < 0 || i >= r.w || j >= r.h) return -1;
  if (!r.rows) return j * r.w + i;
  let lo = r.rows[j], hi = r.rows[j + 1] - 1;
  while (lo < hi) {
    const k = lo + ((hi - lo) >>> 1);
    if (r.ends![k] <= i) lo = k + 1; else hi = k;
  }
  return lo;
}
