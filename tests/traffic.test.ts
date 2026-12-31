import { test } from "node:test";
import assert from "node:assert/strict";
import { Net } from "../src/net.ts";
import { Traffic } from "../src/traffic.ts";

// A straight road split into segments. Planning ahead samples the next
// three junctions, which can be a long way from the actual car.
function road() {
  const grid = { x0: 0, z0: -120, w: 2, h: 2, step: 240 };
  const nodes = Array.from({ length: 7 }, (_, i) => [40 * i, 0]);
  const edges = nodes.slice(1).map(([x], a) => ({
    a, b: a + 1, one: 1, lanes: 1, wide: 1, speed: 40,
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
