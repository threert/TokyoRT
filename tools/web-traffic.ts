import type { Net } from "../src/net.ts";
import { Traffic, KINDS, type Car } from "../src/traffic.ts";
import { FLEET, TRAFFIC, type Scene } from "../src/preview/data.ts";

// Measure the inner body independently of the driver's collision test.
// Ignore mirrors, rounded bumper corners and contacts below 6 cm.
function body(c: Car, length: number) {
  const wheel = Math.hypot(c.fx - c.bx, c.fz - c.bz);
  return {
    x: (c.fx + c.bx) / 2, z: (c.fz + c.bz) / 2, h: length / 2,
    u: (c.fx - c.bx) / wheel, v: (c.fz - c.bz) / wheel
  };
}
type Body = ReturnType<typeof body>;
function apart(a: Body, b: Body) {
  const x = a.x - b.x, z = a.z - b.z, w = 0.78;
  const cos = Math.abs(a.u * b.u + a.v * b.v), sin = Math.abs(a.u * b.v - a.v * b.u);
  return Math.abs(x * a.u + z * a.v) + 0.06 >= a.h + b.h * cos + w * sin ||
    Math.abs(x * a.v - z * a.u) + 0.06 >= w * (1 + cos) + b.h * sin;
}

/** Replay the exported road graph at several simulation rates, independent
 * of rendering performance. Include traffic behind the starting camera. */
export function auditTraffic(net: Net, s: Scene) {
  const [x, z, yaw] = s.view, a = (yaw - 90) * Math.PI / 180;
  const y = net.height(x, z) + (net.kind(x, z) === 1 ? 0.15 : 0) + 1.64;
  const kinds = KINDS.filter(k => FLEET.some(name => name === k.piece));
  const rates = [10, 15, 24, 30, 45, 60], seconds = 180, start = net.time;
  let frames = 0, moving = 0, overlaps = 0;
  try {
    for (const rate of rates) {
      net.time = 0;
      const traffic = new Traffic(net, TRAFFIC.cars, TRAFFIC.carReach, kinds);
      traffic.view.x = Math.cos(a);
      traffic.view.z = Math.sin(a);
      for (let frame = 0; frame < rate * seconds; frame++) {
        traffic.update(x, z, 1 / rate, undefined, undefined, y);
        net.time += 1 / rate;
        frames++;
        const cars = traffic.cars.filter(c => c.live);
        const bodies = cars.map(c => body(c, kinds[c.kind].length));
        for (let i = 0; i < cars.length; i++) {
          if (cars[i].v > 1) moving++;
          const p = bodies[i];
          for (let j = 0; j < i; j++) {
            const q = bodies[j];
            if (Math.abs(p.x - q.x) > 6 || Math.abs(p.z - q.z) > 6 || apart(p, q) || apart(q, p)) continue;
            const floor = (c: Car) => Number.isNaN(c.fy) ? net.height(c.fx, c.fz) : c.fy;
            if (Math.abs(floor(cars[i]) - floor(cars[j])) < 1.9) overlaps++;
          }
        }
      }
    }
  } finally { net.time = start; }
  if (overlaps || !moving) throw new Error(`${s.key}: ${overlaps} overlapping car pairs across ${frames} frames, ${moving} moving samples`);
  return { rates, seconds, frames, overlaps, movingPerFrame: moving / frames };
}
