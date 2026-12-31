import { Near, type Lane, type Net } from "./net.ts";
import type { Contact } from "./placement.ts";

// Work in the car's local axes. Resolve a walker along the shorter way
// out. Looking along a long road makes very small lateral errors visible.
type Point = { x: number; z: number };
export function halfWidth(length: number) { return length >= 6 ? 1.25 : 0.96; }
export function inBody(point: Point, x: number, z: number, u: number, v: number, length: number, radius: number, push = false) {
  const dx = point.x - x, dz = point.z - z;
  const a = dx * u + dz * v, b = dz * u - dx * v;
  const along = length / 2 + radius - Math.abs(a), across = halfWidth(length) + radius - Math.abs(b);
  if (along <= 0.00001 || across <= 0.00001) return false;
  if (push) {
    const da = along < across ? a < 0 ? -along : along : 0;
    const db = along < across ? 0 : b < 0 ? -across : across;
    point.x += da * u - db * v;
    point.z += da * v + db * u;
  }
  return true;
}

/** Parked vehicles can occupy a station pickup lane. Keep the original
 * spaces and direct through traffic to the closest usable lane. */
export class Parking {
  private readonly net: Net;
  private readonly stands: Contact[] = [];
  private readonly near = new Near(12);
  private readonly at = new Float32Array(5);
  private blocked = new WeakMap<Lane, boolean[]>();
  constructor(net: Net) { this.net = net; }

  reset(each: (visit: (space: Contact) => void) => void) {
    this.blocked = new WeakMap();
    this.stands.length = 0;
    this.near.clear();
    each(p => {
      this.near.add(this.stands.length, p[0], p[1]);
      this.stands.push(p);
    });
  }
  get empty() { return this.stands.length === 0; }

  /** Separate on the four axes of the two bodies. The second vehicle can
   * be turned, and the same road in plan may be on a different deck. */
  occupied(x: number, z: number, y: number, u: number, v: number, h: number, w: number) {
    if (this.empty) return false;
    let hit = false;
    this.near.each(x, z, h + 8, i => {
      if (hit) return;
      const p = this.stands[i], dx = x - p[0], dz = z - p[1];
      if (Math.abs(dx) > h + p[4] + 2 || Math.abs(dz) > h + p[4] + 2) return;
      const c = Math.abs(u * p[2] + v * p[3]), s = Math.abs(u * p[3] - v * p[2]);
      if (Math.abs(dx * u + dz * v) >= h + c * p[4] + s * p[5] ||
          Math.abs(dx * v - dz * u) >= w + c * p[5] + s * p[4] ||
          Math.abs(dx * p[2] + dz * p[3]) >= p[4] + c * h + s * w ||
          Math.abs(dx * p[3] - dz * p[2]) >= p[5] + c * w + s * h) return;
      hit = Math.abs((Number.isNaN(y) ? this.net.height(x, z) : y) - p[6]) < 2;
    });
    return hit;
  }

  /** Check the bends as well as the ends. Only inspect roads used by
   * drivers, once per layout. Exact placement is tested again at each step. */
  side(lane: Lane, wanted: number) {
    if (lane.lanes === 1 || this.empty) return wanted;
    let busy = this.blocked.get(lane);
    if (!busy) {
      busy = [];
      const a = this.at, n = Math.ceil(lane.length / 2);
      for (let side = 0; side < lane.lanes; side++) {
        for (let j = 0; j < n; j++) {
          this.net.place(lane, lane.length * (j + 0.5) / n, side, a);
          if (this.occupied(a[0], a[1], a[4], a[2], a[3], 1, 1.25)) { busy[side] = true; break; }
        }
      }
      this.blocked.set(lane, busy);
    }
    if (!busy[wanted]) return wanted;
    for (let i = 1; i < lane.lanes; i++) {
      if (wanted + i < lane.lanes && !busy[wanted + i]) return wanted + i;
      if (wanted >= i && !busy[wanted - i]) return wanted - i;
    }
    return wanted;
  }
}
