// A walk from one kerb to another. The pavement raster decides where a queue
// can wait, the measured paint decides which way it faces.
import { across, approaches, type Crossing } from "./crosswalks.ts";
import { CROSSING, SHARED, WALK, type Net } from "./net.ts";

export type WalkLine = { transfer: boolean; x: number; z: number; dx: number; dz: number; length: number; junction: number; angle: number };
export type Trip = { line: WalkLine; started: boolean; delay: number };
const waiting = (k: number) => k === WALK || k === SHARED;

/** Both ends must be reachable, not just a point inside the road. A kerb can
 * be oblique and a one-metre raster can move the last step by a metre. */
function land(net: Net, p: Crossing, t: number, direction: number) {
  const s = direction === 1 ? 0 : p.length;
  for (let i = 5; i >= -5; i -= 0.25) {
    const a = s + i * direction, b = a - 0.52 * direction;
    if (waiting(net.kind(...across(p, a, t))) && waiting(net.kind(...across(p, b, t)))) return b;
  }
}

export function walkLines(net: Net): WalkLine[] {
  const lines: WalkLine[] = [];
  for (const plan of approaches) {
    const [x0, z0, x1, z1] = plan.extent;
    const junction = net.junctions.findIndex(j => j.crossing && j.x >= x0 && j.x <= x1 && j.z >= z0 && j.z <= z1);
    if (junction < 0) continue;
    for (const p of plan.paths) {
      // Counterflow leaves a shoulder-width buffer at the outside edge.
      const count = Math.max(2, Math.floor((p.width - 0.4) / 0.69));
      for (let i = 0; i < count; i++) {
        const t = (p.width - 0.4) * ((i + 0.5) / count - 0.5);
        const left = land(net, p, t, 1), right = land(net, p, t, -1);
        if (left === undefined || right === undefined || right - left < 3) continue;
        let continuous = true, road = false;
        for (let s = left; s < right; s += 0.4) {
          const k = net.kind(...across(p, s, t));
          if (!k) { continuous = false; break; }
          if (k === CROSSING) road = true;
        }
        if (!continuous || !road) continue;
        const direction = i < count / 2 ? 1 : -1;
        const [x, z] = across(p, direction > 0 ? left : right, t);
        const dx = p.dx * direction, dz = p.dz * direction;
        lines.push({ x, z, dx, dz, transfer: !!p.transfer, junction, length: right - left, angle: Math.atan2(dz, dx) });
      }
    }
  }
  return lines;
}

/** Join an existing flow while walking towards it. Do not turn people already
 * on the carriageway, or make them take a shortcut through a closed corner. */
export function destination(lines: WalkLine[], x: number, z: number, heading: number) {
  let best: WalkLine | undefined, distance = Infinity;
  for (const line of lines) {
    const dx = x - line.x, dz = z - line.z;
    const depth = line.transfer ? 9 : 4.5;
    if (Math.abs(dx) > depth + 0.6 || Math.abs(dz) > depth + 0.6) continue;
    const back = -(dx * line.dx + dz * line.dz), side = Math.abs(dx * line.dz - dz * line.dx);
    if (side > 0.56 || back < 0 || back > depth || Math.cos(heading - line.angle) < 0.34) continue;
    const score = back + side * 2;
    if (score < distance) { distance = score; best = line; }
  }
  return best;
}

/** Breadth-first distances along connected pavement. A field covers the
 * approaches of one junction. A wall, an unrelated lane or a stair enclosure
 * stops the search. The last few metres choose an individual place in line. */
type Field = { x0: number; z0: number; w: number; h: number; distance: Uint16Array };
const approachRange = 88;
export function catchments(net: Net, lines: WalkLine[]): Field[] {
  const fields: Field[] = [];
  for (const id of new Set(lines.map(l => l.junction))) {
    const goals = lines.filter(l => l.junction === id);
    const xs = goals.map(l => l.x), zs = goals.map(l => l.z);
    const x0 = Math.floor(Math.min(...xs)) - approachRange, z0 = Math.floor(Math.min(...zs)) - approachRange;
    const w = Math.ceil(Math.max(...xs)) + approachRange - x0, h = Math.ceil(Math.max(...zs)) + approachRange - z0;
    const distance = new Uint16Array(w * h), queue = new Uint32Array(w * h);
    const neighbours = [-1, 1, w, -w];
    let n = 0;
    for (const l of goals) {
      const k = Math.floor(l.z - z0) * w + Math.floor(l.x - x0);
      if (distance[k]) continue;
      distance[k] = 1; queue[n++] = k;
    }
    for (let i = 0; i < n; i++) {
      const k = queue[i], d = distance[k] + 1;
      if (d > approachRange) break;
      for (const offset of neighbours) {
        const j = k + offset;
        if (distance[j]) continue;
        const x = x0 + (j % w) + 0.5, z = z0 + Math.floor(j / w) + 0.5;
        if (!waiting(net.kind(x, z))) continue;
        distance[j] = d; queue[n++] = j;
      }
    }
    fields.push({ x0, z0, w, h, distance });
  }
  return fields;
}

/** Cost to reach any departure kerb on this pavement. Zero means no route. */
export function walkDistance(fields: Field[], x: number, z: number) {
  let best = 0;
  for (const f of fields) {
    const i = Math.floor(x - f.x0), j = Math.floor(z - f.z0);
    if (i < 0 || j < 0 || i >= f.w || j >= f.h) continue;
    const d = f.distance[j * f.w + i];
    if (d && (!best || d < best)) best = d;
  }
  return best;
}
