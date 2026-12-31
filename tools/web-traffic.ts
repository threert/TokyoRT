import { confine } from "@threert/three/preview";
import type { Net } from "../src/net.ts";
import type { Contact } from "../src/placement.ts";
import type { Walls } from "../src/walls.ts";
import { Traffic, KINDS, type Car } from "../src/traffic.ts";
import { FLEET, TRAFFIC, type Scene } from "../src/preview/data.ts";

// Measure the inner body independently of the driver's collision test.
// Ignore mirrors, rounded bumper corners and contacts below 6 cm.
function body(c: Car, length: number) {
  const wheel = Math.hypot(c.fx - c.bx, c.fz - c.bz);
  return {
    x: (c.fx + c.bx) / 2, z: (c.fz + c.bz) / 2, h: length / 2, w: 0.78,
    u: (c.fx - c.bx) / wheel, v: (c.fz - c.bz) / wheel
  };
}
type Body = ReturnType<typeof body>;
function apart(a: Body, b: Body) {
  const x = a.x - b.x, z = a.z - b.z;
  const cos = Math.abs(a.u * b.u + a.v * b.v), sin = Math.abs(a.u * b.v - a.v * b.u);
  return Math.abs(x * a.u + z * a.v) + 0.06 >= a.h + b.h * cos + b.w * sin ||
    Math.abs(x * a.v - z * a.u) + 0.06 >= a.w + b.w * cos + b.h * sin;
}

/** Replay at fixed update rates, independent of rendering performance.
 * Include traffic behind the camera and actual exported parking spaces. */
export function auditTraffic(net: Net, s: Scene, parked: Contact[], walls: Walls, straight: number) {
  const [x, z, yaw] = s.view, initial = (yaw - 90) * Math.PI / 180;
  const floor = (x: number, z: number) => net.height(x, z) + (net.kind(x, z) === 1 ? 0.15 : 0) + 1.64;
  const spaces = parked.map(([x, z, u, v, h, w, y]) => ({ x, z, u, v, h: h - 0.06, w: Math.min(0.86, w - 0.06), y }));
  const kinds = KINDS.filter(k => FLEET.some(name => name === k.piece));
  const rates = [10, 15, 24, 30, 45, 60], seconds = 180, start = net.time;
  const routes = ["walk", "run", "circle", "weave"], mobileRates = [12, 15, 24, 30, 45, 60];
  function replay(paths: string[], hz: number[], duration: number) {
    let frames = 0, moving = 0, overlaps = 0, parking = 0, camera = 0, metres = 0;
    for (const path of paths) for (const rate of hz) {
      const traffic = new Traffic(net, TRAFFIC.cars, TRAFFIC.carReach, kinds);
      const at = { x, z, y: floor(x, z) }, dt = 1 / rate;
      const speed = path === "walk" || path === "circle" ? 2.1 : 5.2;
      const leg = Math.floor(Math.min(45, straight - 1) / speed / dt), turn = Math.round(0.92 / dt);
      traffic.walking = true;
      traffic.reserve(add => parked.forEach(add));
      net.time = 0;
      let heading = initial, passed = 0;
      const tick = (step: number) => {
        traffic.view.x = Math.cos(heading);
        traffic.view.z = Math.sin(heading);
        traffic.update(at.x, at.z, step, undefined, undefined, at.y);
        net.time += step;
      };
      if (path !== "still") {
        for (let i = 0; i < 6; i++) tick(1 / 30);
        tick(0);
      }
      for (let frame = 0; frame < rate * duration; frame++) {
        const time = frame * dt, phase = frame % (leg + turn);
        if (path === "circle") heading = initial + time * 0.177;
        else if (path === "weave") heading = initial + Math.sin(time * 0.35) * 1.48 + Math.floor(time / 17) * Math.PI;
        else if (path !== "still") heading = initial + Math.PI *
          (Math.floor(frame / (leg + turn)) + Math.max(0, (phase - leg + 1) / turn));
        if (path === "circle" || path === "weave" || path !== "still" && phase < leg) {
          const u = at.x, v = at.z;
          walls.move(at, Math.cos(heading) * speed * dt, Math.sin(heading) * speed * dt, traffic);
          const edge = confine(s.walk, at.x, at.z, 6);
          at.x = edge.x; at.z = edge.z;
          at.y += (floor(at.x, at.z) - at.y) * (1 - Math.exp(-dt * 15));
          metres += Math.hypot(at.x - u, at.z - v);
        }
        tick(dt);
        frames++;
        // Test a hypothetical reset without disturbing the live simulation.
        const home = path !== "still" && frame % rate === 0 ? walls.returnTo(x, z, traffic) : undefined;
        const bodies: (Body & { y: number })[] = [];
        for (const c of traffic.cars) if (c.live) {
          if (c.v > 1) passed++;
          const p = { ...body(c, kinds[c.kind].length), y: Number.isNaN(c.fy) ? net.height(c.fx, c.fz) : c.fy };
          if (home) {
            const u = home.x - p.x, v = home.z - p.z;
            if (Math.abs(floor(home.x, home.z) - 1.64 - p.y) < 1.9 &&
              Math.abs(u * p.u + v * p.v) < p.h && Math.abs(u * p.v - v * p.u) < p.w)
              throw new Error(`${s.key} ${path} ${rate} Hz: reset inside a car`);
          }
          const dx = at.x - p.x, dz = at.z - p.z;
          if (Math.abs(at.y - 1.64 - p.y) < 1.9 && Math.abs(dx * p.u + dz * p.v) < p.h - 0.06 &&
            Math.abs(dx * p.v - dz * p.u) < p.w - 0.06) camera++;
          for (const q of bodies) if (Math.abs(p.x - q.x) <= 6 && Math.abs(p.z - q.z) <= 6 &&
            Math.abs(p.y - q.y) < 1.9 && !apart(p, q) && !apart(q, p)) overlaps++;
          for (const q of spaces) if (Math.abs(p.y - q.y) < 1.9 && !apart(p, q) && !apart(q, p)) parking++;
          bodies.push(p);
        }
      }
      if (!passed || overlaps || parking || camera)
        throw new Error(`${s.key} ${path} ${rate} Hz: ${overlaps} traffic, ${parking} parked, ${camera} camera overlaps, ${passed} moving samples`);
      moving += passed;
    }
    return { frames, overlaps, parking, camera, metres: Math.round(metres), movingPerFrame: moving / frames };
  }
  try {
    return { rates, seconds, parked: parked.length, ...replay(["still"], rates, seconds),
      motion: { routes, rates: mobileRates, seconds: 90, ...replay(routes, mobileRates, 90) } };
  } finally { net.time = start; }
}
