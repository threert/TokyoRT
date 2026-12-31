import { test } from "node:test";
import assert from "node:assert/strict";
import { Net } from "../src/net.ts";
import { Traffic } from "../src/traffic.ts";
import { inBody, Parking } from "../src/clearance.ts";
import { Walls } from "../src/walls.ts";

// A straight road split into segments. Planning ahead samples the next
// three junctions, which can be a long way from the actual car.
function road(lanes = 1) {
  const grid = { x0: 0, z0: -120, w: 2, h: 2, step: 240 };
  const nodes = Array.from({ length: 7 }, (_, i) => [40 * i, 0]);
  const edges = nodes.slice(1).map(([x], a) => ({
    a, b: a + 1, one: 1, lanes, wide: 1, speed: 40,
    pts: [x - 40, 0, 0, x, 0, 0]
  }));
  return Net.from({
    nodes, edges, signals: [], terrain: { ...grid, min: 0, max: 0 }, walk: grid, tops: grid,
  }, new ArrayBuffer(16), new ArrayBuffer(4), new ArrayBuffer(4));
}

test("cars entering in the same frame reserve their own position before the next spawn", () => {
  const traffic = new Traffic(road(), 46, 120);
  traffic.update(120, 6, 0);
  const cars = traffic.cars.filter(c => c.live).sort((a, b) => a.fx - b.fx);
  assert.ok(cars.length >= 10 && cars.some(c => c.route.length === 3));
  for (let i = 1; i < cars.length; i++) {
    const prev = cars[i - 1], next = cars[i];
    // The spawn rule reserves 11 m between front axles.
    assert.ok(next.fx - prev.fx >= 11, `cars at ${prev.fx} and ${next.fx} share the same space`);
  }
});

function approach() {
  const net = road(), traffic = new Traffic(net, 2, 120);
  net.time = 1;
  const [rear, front] = traffic.cars;
  // Car zero is between driving decisions. It will enter the next lane
  // on this update and hit the stopped leader unless the pose is checked.
  for (const [car, lane, s] of [[rear, 0, 39.8], [front, 1, 4.9]] as const) {
    const x = lane * 40 + s;
    Object.assign(car, { live: true, lane, s, v: lane ? 0 : 8, fx: x, bx: x - traffic.kinds[car.kind].length * 0.58, ox: x });
    car.route.push(lane + 1, lane + 2, lane + 3);
    car.sides.push(0, 0, 0);
  }
  return { net, traffic, rear, front };
}

test("braking at a junction preserves the route and the last complete pose", () => {
  const { traffic, rear } = approach();
  const axle = rear.bx;
  traffic.update(30, 8, 0.1);
  assert.equal(rear.v, 0);
  assert.equal(rear.lane, 0);
  assert.deepEqual(rear.route, [1, 2, 3]);
  assert.deepEqual([rear.fx, rear.bx, rear.s, rear.gone], [39.8, axle, 39.8, 0]);
});

test("a car on a flyover cannot block the street below", () => {
  const { traffic, rear, front } = approach();
  front.fy = front.by = 8;
  traffic.update(30, 8, 0.1);
  assert.equal(rear.lane, 1);
  assert.ok(rear.fx > 40);
  assert.deepEqual(rear.route, [2, 3, 4]);
});

test("a queue still in sight is not recycled when it has waited for 90 seconds", () => {
  const { traffic, rear } = approach();
  traffic.view.x = 1;
  traffic.view.z = 0;
  rear.stuck = 91;
  traffic.update(30, 8, 0.1);
  assert.ok(rear.live);
  assert.equal(rear.born, 0);
});

test("a near car at a dead end brakes without disappearing in front of the walker", () => {
  const net = road(), traffic = new Traffic(net, 1, 120);
  net.time = 1;
  const car = traffic.cars[0];
  Object.assign(car, { live: true, lane: 5, v: 8, s: 39.8, fx: 239.8, ox: 239.8, bx: 239.8 - traffic.kinds[0].length * 0.58 });
  traffic.view.x = 1;
  for (let i = 0; i < 120; i++) {
    traffic.update(220, 4, 0.1, undefined, undefined, 1.64);
    net.time += 0.1;
  }
  assert.equal(car.live, true);
  assert.equal(car.v, 0);
  assert.ok(Math.abs(car.fx - 239.8) < 1e-5);
  assert.equal(car.born, 0);
});

test("a taxi stand reserves its own lane until its block leaves the stream", () => {
  const net = road(3), parking = new Parking(net), lane = net.lanes[0];
  parking.reset(add => add([20, 0, 1, 0, 2.2, 0.94, 0, 1]));
  assert.equal(parking.side(lane, 1), 2);
  assert.equal(parking.side(lane, 0), 0);
  assert.equal(parking.side(lane, 2), 2);
  assert.ok(parking.occupied(20, 2.1, NaN, 0, 1, 1.8, 0.96));
  assert.ok(!parking.occupied(20, 0, 5, 1, 0, 2, 1));
  parking.reset(() => {});
  assert.equal(parking.side(lane, 1), 1);
});

test("through traffic can still take the other lanes past a waiting taxi", () => {
  const net = road(3), traffic = new Traffic(net, 25, 120);
  traffic.reserve(add => {
    for (let x = 10; x < 240; x += 20) add([x, 0, 1, 0, 2.22, 0.98, 0, 1]);
  });
  for (let i = 0; i < 200; i++) {
    traffic.update(120, 8, 1 / 20);
    net.time += 1 / 20;
    const cars = traffic.cars.filter(c => c.live);
    assert.ok(cars.length > 5);
    assert.ok(cars.every(c => c.side !== 1 && !c.sides.includes(1)));
  }
  assert.ok(traffic.cars.some(c => c.live && c.gone > 30));
});

test("on a narrow road a driver stops before entering a parked body", () => {
  const { traffic, rear, front } = approach();
  front.fy = front.by = 8;
  traffic.reserve(add => add([43.15, 0, 1, 0, 2, 0.95, 0, 1]));
  assert.ok(rear.live && front.live);
  traffic.update(30, 8, 0.1);
  assert.equal(rear.fx, 39.8);
  assert.equal(rear.v, 0);
  assert.deepEqual(rear.route, [1, 2, 3]);
});

test("a new parking block removes a conflicting spawn and keeps the car on the bridge", () => {
  const { traffic, rear, front } = approach();
  front.fy = front.by = 8;
  traffic.reserve(add => add([40, 0, 1, 0, 2.2, 1, 0, 1]));
  assert.equal(rear.live, false);
  assert.equal(front.live, true);
});

test("the pedestrian cannot walk through a stopped car or get trapped at a door", () => {
  const { traffic, rear } = approach();
  const walls = new Walls(() => 0);
  traffic.walking = true;
  traffic.update(30, 8, 0.1, undefined, undefined, 1.64);
  const at = { x: (rear.fx + rear.bx) / 2, z: -4 };
  walls.move(at, 0, 7, traffic);
  assert.ok(at.z < -1.2 && at.z > -1.4);
  walls.move(at, -6, 0, traffic);
  walls.move(at, 0, 5, traffic);
  assert.ok(at.z > 3);
});

test("returning to an occupied start finds room even between two stopped cars", () => {
  const { traffic, rear, front } = approach();
  const walls = new Walls(() => 0);
  traffic.walking = true;
  traffic.update(30, 8, 0.1, undefined, undefined, 1.64);
  front.fx = rear.fx; front.bx = rear.bx;
  rear.fz = rear.bz = -1.08;
  front.fz = front.bz = 1.08;
  const x = (rear.fx + rear.bx) / 2;
  const at = walls.returnTo(x, 0, traffic);
  for (const c of [rear, front]) {
    assert.ok(!inBody(at, x, c.fz, 1, 0, traffic.kinds[c.kind].length, 0.3));
    assert.ok(c.live);
  }
  assert.deepEqual(walls.returnTo(x, 8, traffic), { x, z: 8 });
});

test("the pedestrian radius follows a turned door and leaves a way along it", () => {
  const u = Math.SQRT1_2;
  const p = { x: 0.5 * u, z: -0.5 * u };
  assert.ok(inBody(p, 0, 0, u, u, 4.6, 0.3, true));
  assert.ok(Math.abs(Math.hypot(p.x, p.z) - 1.26) < 1e-5);
  assert.ok(!inBody(p, 0, 0, u, u, 4.6, 0.3));
});

test("a passing nose waits at the walker's position even between braking decisions", () => {
  const check = (walk: boolean, elevation: number) => {
    const { traffic, rear, front } = approach();
    traffic.walking = walk;
    front.fy = front.by = 8;
    traffic.update(41.3, 0, 0.1, undefined, undefined, elevation + 1.64);
    return rear.fx;
  };
  assert.equal(check(true, 0), 39.8);
  assert.ok(check(true, 8) > 40);
  assert.ok(check(false, 0) > 40);
});
