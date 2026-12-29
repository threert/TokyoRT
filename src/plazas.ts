import { entrances, type Entrance } from "./survey/plazas.ts";
import type { PlanPoint } from "./survey/crossings.ts";

export type Stair = Entrance & {
  length: number; tx: number; tz: number; x: number; z: number;
};
export function stair(e: Entrance): Stair {
  const [x, z] = e.back, u = e.mouth[0] - x, v = e.mouth[1] - z, length = Math.hypot(u, v);
  return { ...e, x, z, length, tx: u / length, tz: v / length };
}
export const stairs = entrances.map(stair);

export function withinStair(s: Stair, x: number, z: number, margin = 0) {
  const u = (x - s.x) * s.tx + (z - s.z) * s.tz;
  return u >= -margin && u <= s.length + margin &&
    Math.abs((z - s.z) * s.tx - (x - s.x) * s.tz) <= s.width / 2 + margin;
}
export const atStair = (x: number, z: number, pad = 0) => stairs.some(s => withinStair(s, x, z, pad));
export const stepPoint = (s: Stair, u: number, w: number): PlanPoint =>
  [s.x + u * s.tx - w * s.tz, s.z + u * s.tz + w * s.tx];
export function stairRing(s: Stair, inset = 0) {
  const h = s.width / 2 - inset, u = s.length - inset;
  return [stepPoint(s, inset, -h), stepPoint(s, u, -h), stepPoint(s, u, h), stepPoint(s, inset, h)];
}
export function inBlock(s: Stair, x: number, z: number, w: number, h: number) {
  const pad = s.width / 2;
  return Math.min(s.x, s.mouth[0]) - pad <= x + w && Math.max(s.x, s.mouth[0]) + pad >= x &&
    Math.min(s.z, s.mouth[1]) - pad <= z + h && Math.max(s.z, s.mouth[1]) + pad >= z;
}

/** The public walk grid has no underground level. Both the queue search and
 * the walking simulation must treat stairwells as walls. */
export function reserveStairs(walk: Uint8Array, grid: { x0: number; z0: number; w: number; h: number }) {
  const { x0, z0, w, h } = grid;
  for (const s of stairs) {
    if (!inBlock(s, x0, z0, w, h)) continue;
    const r = Math.ceil(s.length + s.width);
    for (let i = Math.max(0, Math.floor(s.x - x0 - r)); i < w && i < s.x - x0 + r; i++)
      for (let j = Math.max(0, Math.floor(s.z - z0 - r)); j < h && j < s.z - z0 + r; j++)
        if (withinStair(s, x0 + i + 0.5, z0 + j + 0.5, 0.55)) walk[j * w + i] = 0;
  }
}
