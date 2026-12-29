import { junctionPlans, type JunctionPlan, type PlanPoint, type Walkway } from "./survey/crossings.ts";

export type Crossing = Walkway & { dx: number; dz: number; length: number };
export type Junction = Omit<JunctionPlan, "paths"> & { paths: Crossing[] };
export const approaches: Junction[] = junctionPlans.map(plan => ({
  ...plan,
  paths: plan.paths.map(p => {
    const x = p.b[0] - p.a[0], z = p.b[1] - p.a[1], length = Math.hypot(x, z);
    return { ...p, dx: x / length, dz: z / length, length };
  })
}));

export function atJunction(x: number, z: number, margin = 0) {
  for (const j of approaches) {
    const [x0, z0, x1, z1] = j.extent;
    if (x >= x0 - margin && x <= x1 + margin && z >= z0 - margin && z <= z1 + margin) return j;
  }
}

/** A signed distance along a crossing and to the side, in metres. */
export function across(p: Crossing, distance: number, side: number): PlanPoint {
  distance -= (p.skew ?? 0) * side;
  return [p.a[0] + distance * p.dx - side * p.dz, p.a[1] + distance * p.dz + side * p.dx];
}
export function inCrossing(p: Crossing, x: number, z: number, end = 0, side = 0) {
  const u = x - p.a[0], v = z - p.a[1], lateral = v * p.dx - u * p.dz;
  const s = u * p.dx + v * p.dz + lateral * (p.skew ?? 0);
  return s >= -end - p.paint / 2 && s <= p.length + end + p.paint / 2 &&
    Math.abs(lateral) <= p.width / 2 + side;
}

export function openApproach(x: number, z: number, back: number, clearance: number) {
  const j = atJunction(x, z, back + clearance);
  return j?.paths.some(p => inCrossing(p, x, z, back, clearance)) ?? false;
}

export function inSplay(x: number, z: number) {
  const j = atJunction(x, z);
  if (!j) return false;
  for (const ring of j.splay) {
    let inside = false;
    for (let i = 0, k = ring.length - 1; i < ring.length; k = i++) {
      const [x0, z0] = ring[k], [x1, z1] = ring[i];
      if ((z0 > z) !== (z1 > z) && x < (x1 - x0) * (z - z0) / (z1 - z0) + x0) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}

/** Apply once to the 1 m simulation grid. Leave the sidewalks at either end as waiting areas. */
export function markCrossings(walk: Uint8Array, w: { x0: number; z0: number; w: number; h: number }, crossing: number, pavement: number) {
  for (const plan of approaches) {
    const [x0, z0, x1, z1] = plan.extent;
    for (let j = Math.max(0, Math.floor(z0 - w.z0)); j < Math.min(w.h, z1 - w.z0); j++) {
      for (let i = Math.max(0, Math.floor(x0 - w.x0)); i < Math.min(w.w, x1 - w.x0); i++) {
        const x = i + w.x0 + 0.5, z = j + w.z0 + 0.5, k = j * w.w + i;
        if (walk[k] === crossing || inSplay(x, z)) walk[k] = 0;
        // A coarse pavement cell may intrude into a lane. Reserve the
        // entire stripe, so a person never queues an arm's length from a bus.
        if (plan.paths.some(p => inCrossing(p, x, z, walk[k] === pavement ? 0.28 : 3.75, 0.3))) walk[k] = crossing;
      }
    }
  }
}

/** Simulation timing, not a claim about a particular city's controller.
 * Reserve enough time for a late entrant to cross the longest arm. */
export function crossingClock(plan: Junction) {
  // Allow a turning bus to pass the far kerb after the last amber.
  const enter = 42, finish = enter + 12;
  const clear = Math.ceil((Math.max(...plan.paths.map(p => p.length)) + 2) / 1.32);
  return { enter, finish, cycle: finish + clear + 2 };
}

/** Distance back from the last node to the stop bar on the incoming lane.
 * The incoming edge can be shorter than this when the road map has a split. */
export function stopAt(plan: Junction, line: Float32Array) {
  const n = line.length, x = line[n - 3], z = line[n - 2];
  const length = Math.hypot(x - line[n - 6], z - line[n - 5]);
  if (!length) return;
  const dx = (x - line[n - 6]) / length, dz = (z - line[n - 5]) / length;
  let match: number | undefined, score = Infinity;
  for (const [[a, b], [c, d], width] of plan.lines) {
    if (width < 0.3) continue;
    const len = Math.hypot(a - c, b - d);
    const azimuth = Math.abs((a - c) * dx + (b - d) * dz) / len;
    if (azimuth > 0.42) continue;
    const u = (a + c) / 2 - x, v = (b + d) / 2 - z;
    // Outbound lanes across the same paint have already cleared the light.
    const [x0, z0, x1, z1] = plan.extent;
    if ((x0 + x1 - a - c) * dx + (z0 + z1 - b - d) * dz <= 0) continue;
    const back = -(u * dx + v * dz), side = Math.abs(v * dx - u * dz);
    if (back < -2 || back > 38 || side > len / 2 + 3.2) continue;
    const cost = side + azimuth * 12;
    if (cost < score) { score = cost; match = Math.max(0, back); }
  }
  return match;
}
