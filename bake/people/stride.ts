// Contact patches measured on the actual skin of a shoe. Coordinates are in
// model metres after the pose has been grounded and centred over its origin.
import type { Rig } from "./rig.ts";

const rounded = (v: number) => Math.round(v * 1e4) / 1e4;
function middle(values: number[]) {
  values.sort((a, b) => a - b);
  const i = values.length >> 1;
  return values.length % 2 ? values[i] : (values[i - 1] + values[i]) * 0.5;
}

/** Horizontal travel of the planted patch, from the previous pose to this
 * one. Count vertices close to the floor in both poses, including toe-off. */
export function planted(from: Float32Array, now: Float32Array) {
  const side: number[] = [], forward: number[] = [];
  for (let i = 0; i < now.length; i += 3) {
    if (Math.max(now[i + 1], from[i + 1]) > .014) continue;
    side.push(from[i] - now[i]);
    forward.push(from[i + 2] - now[i + 2]);
  }
  return side.length ? [middle(side), middle(forward)] : undefined;
}

/** The simulated actor moves at the speed of the whole cycle. Restore
 * the small shifts of the hips needed to keep each plant fixed. A cycle
 * must return to the same offset, without changing stride or mean position. */
export function sway(delta: (number[] | undefined)[]) {
  const n = delta.length;
  if (!n) return;
  for (const d of delta) if (!d || !Number.isFinite(d[0] + d[1])) return;
  const out = Array.from({ length: n }, () => [0, 0]);
  for (let axis = 0; axis < 2; axis++) {
    const mean = delta.reduce((s, d) => s + d![axis], 0) / n;
    for (let k = 1; k < n; k++) out[k][axis] = out[k - 1][axis] + delta[k]![axis] - mean;
    const centre = out.reduce((s, d) => s + d[axis], 0) / n;
    for (const d of out) d[axis] = rounded(d[axis] - centre);
  }
  if (out.some(d => !Number.isFinite(d[0] + d[1]) || Math.hypot(...d) > .075)) return;
  return out;
}

/** Heel and forefoot, each a local point at the bottom of its patch.
 * Mesh formats without named foot bones can keep using the ordinary ray shadows. */
export function soles(rig: Pick<Rig,"bones"|"joints"|"weights">, p: Float32Array) {
  const feet = ["LeftFoot", "LeftToeBase", "RightFoot", "RightToeBase"];
  const which = rig.bones.map(name => feet.indexOf(name)), patches: number[][] = [[],[],[],[]];
  if (feet.some((_, j) => !which.includes(j))) return;
  for (let v = 0; v < p.length / 3; v++) {
    if (p[3 * v + 1] > .48) continue;
    let group = -1, weight = .32;
    for (let j = v * 4; j < v * 4 + 4; j++) {
      const k = which[rig.joints[j]];
      if (k >= 0 && rig.weights[j] > weight) { group = k; weight = rig.weights[j]; }
    }
    if (group >= 0) patches[group].push(3 * v);
  }
  const out: number[] = [];
  for (const indices of patches) {
    if (!indices.length) return;
    const y = indices.reduce((v,i) => Math.min(v, p[i+1]), Infinity);
    const low = indices.filter(i => p[i+1] <= y + .035);
    out.push(middle(low.map(i => p[i])), y, middle(low.map(i => p[i+2])));
  }
  return out.map(rounded);
}
