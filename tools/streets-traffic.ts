// Exercise the installed street raster and real gait data, independent of GPU time.
// Keep the same observer through multiple signals, including the clearance intervals.
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { atJunction, inCrossing } from "../src/crosswalks.ts";
import { Crowd, walkerMix } from "../src/crowd.ts";
import { CROSSING, Net } from "../src/net.ts";
import { KINDS, Traffic } from "../src/traffic.ts";
import { crossingCameras } from "./streets-crossing.ts";

export async function exercise(dir: string, fps: number, duration: number, people: number, cars: number) {
  if (![fps, duration, people, cars].every(n => Number.isInteger(n) && n > 0) || fps < 10 || fps > 120)
    throw Error("Supply positive integers with 10 to 120 steps per second");
  const base = join(dir, "city");
  const net = await Net.load(base, true, async file => new Response(await readFile(file)));
  const { user } = JSON.parse(await readFile(join(base, "movers.json"), "utf8"));
  const models: {name: string; speed: number; seconds: number}[] = user.people;
  if (!models.length) throw Error("Bake the city with walking people before exercising the crossing");
  const crowd = new Crowd(net, walkerMix(models), people, 120), traffic = new Traffic(net, cars);
  const [x, lift, z] = crossingCameras[0].eye, y = net.height(x, z) + lift;
  const id = net.junctionAt(x, z), j = net.junctions[id], plan = atJunction(x, z);
  if (!plan || !j?.crossing || duration < j.crossing.cycle * 2) throw Error("The route needs a surveyed junction and at least two cycles");
  const dt = 1 / fps, first = j.shift;
  crowd.eye.splice(0, 3, x, z, y);
  const spot = (i: number): [number, number] => [crowd.people[i].x, crowd.people[i].z];
  const waves: {start: number; peak: number; transfer: number; finished: boolean}[] = [];
  const violations = { red: 0, late: 0, unrouted: 0, blocked: 0, contact: 0, conflict: 0 };
  const examples: Partial<Record<keyof typeof violations, { second: number; x: number; z: number }>> = {};
  let previous = new Set<number>(), signal = 0, walkFrames = 0, trafficFrames = 0;
  for (let i = 0; i < duration * fps; i++) {
    traffic.update(x, z, dt, crowd.near, spot, y);
    crowd.update(x, z, dt, traffic);
    const now = net.walks(id, 0), active = new Set<number>();
    if (now === 2 && signal === 0) waves.push({ start: +(i / fps).toFixed(3), peak: 0, transfer: 0, finished: false });
    const wave = waves.at(-1);
    if (now === 0 && signal > 0 && wave) wave.finished = true;
    const record = (kind: keyof typeof violations, x: number, z: number) => {
      violations[kind]++;
      examples[kind] ??= { second: +(i / fps).toFixed(3), x, z };
    };
    let transfer = 0;
    for (const [k, p] of crowd.people.entries()) {
      if (!p.live || atJunction(p.x, p.z) !== plan || net.kind(p.x, p.z) !== CROSSING) continue;
      if (!now) record("red", p.x, p.z);
      if (!previous.has(k) && now !== 2) record("late", p.x, p.z);
      if (!p.trip?.started) record("unrouted", p.x, p.z);
      if (p.trip?.line.transfer) transfer++;
      active.add(k);
    }
    if (now) {
      walkFrames++;
      if (wave) {
        wave.peak = Math.max(wave.peak, active.size);
        wave.transfer = Math.max(wave.transfer, transfer);
      }
      if (net.state(id, j.axis) || net.state(id, j.axis + Math.PI / 2)) record("conflict", j.x, j.z);
    }
    let drove = false;
    for (const car of traffic.cars) {
      if (!car.live || net.lanes[car.lane].up || atJunction(car.fx, car.fz, 6) !== plan) continue;
      // A vehicle centre on a crossing and a pedestrian centre inside a
      // vehicle are two different faults. Count the latter even on red.
      const cx = (car.fx + car.bx) / 2, cz = (car.fz + car.bz) / 2;
      const dx = car.fx - car.bx, dz = car.fz - car.bz, axles = Math.hypot(dx, dz);
      const half = KINDS[car.kind].length / 2;
      if (plan.paths.some(p => inCrossing(p, cx, cz, -0.25, -0.2))) {
        if (now) record("blocked", cx, cz);
        if (car.v > 1) drove = true;
      }
      for (const k of active) {
        const p = crowd.people[k], u = p.x - cx, v = p.z - cz;
        if (Math.abs(u * dx + v * dz) < half * axles && Math.abs(u * dz - v * dx) < 0.94 * axles)
          record("contact", cx, cz);
      }
    }
    if (drove) trafficFrames++;
    previous = active; signal = now;
    net.time += dt;
  }
  // An empty junction cannot pass because nobody broke a rule.
  const complete = waves.filter(w => w.finished);
  const moving = trafficFrames > fps && complete.length >= Math.max(1, Math.floor(duration / j.crossing.cycle) - 1)
    && complete.every(w => w.peak > 0 && w.transfer > 0);
  return { fps, duration, people, cars, walkFrames, trafficFrames, heldSeconds: +(first - j.shift).toFixed(3),
    waves, violations, examples, pass: moving && Object.values(violations).every(v => v === 0) };
}

if (process.argv[1] && resolve(process.argv[1]) === import.meta.filename) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    fps: { type: "string", default: "15" }, duration: { type: "string", default: "365" },
    people: { type: "string", default: "1000" }, cars: { type: "string", default: "220" }
  } });
  const result = await exercise(positionals[0] ?? "city-shibuya", +values.fps, +values.duration, +values.people, +values.cars);
  console.log(JSON.stringify(result, null, 2));
  if (!result.pass) process.exitCode = 1;
}
