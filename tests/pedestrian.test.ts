import { test } from "node:test";
import assert from "node:assert/strict";
import { approaches, across, inCrossing, crossingClock, stopAt } from "../src/crosswalks.ts";
import { Crowd } from "../src/crowd.ts";
import { Net, CROSSING, WALK } from "../src/net.ts";
import { catchments, walkDistance, walkLines } from "../src/pedestrian.ts";
import { reserveStairs, stairRing, stairs, stepPoint, withinStair } from "../src/plazas.ts";
import { difference } from "../tools/streets-crossing.ts";

const bounds = { x0: -120, z0: 3210, w: 240, h: 240 };
const { x0, z0, w, h } = bounds;
const index = (x: number, z: number) => Math.floor(z - z0) * w + Math.floor(x - x0);

test("stairwells span tiles, leave the landing clear and block the pavement search", () => {
  const walk = new Uint8Array(w * h).fill(WALK);
  reserveStairs(walk, bounds);
  for (const s of stairs) {
    for (let u = 0.25; u < s.length; u += 0.25) {
      assert.equal(walk[index(...stepPoint(s, u, 0))], 0);
      for (const side of [-1, 1]) {
        const xy = stepPoint(s, u, side * (s.width / 2 + 1.5));
        assert.ok(!withinStair(s, ...xy));
        assert.equal(walk[index(...xy)], WALK);
      }
    }
    assert.equal(walk[index(...stepPoint(s, s.length + 1.6, 0))], WALK);
    for (const xy of stairRing(s, 0.09)) assert.ok(withinStair(s, ...xy));
  }
  const split = new Uint8Array(w * h);
  for (let k = 0; k < w; k += w / 2) {
    const tile = new Uint8Array(w / 2 * h).fill(WALK);
    reserveStairs(tile, { ...bounds, x0: x0 + k, w: w / 2 });
    for (let i = 0; i < h; i++) split.set(tile.subarray(i * w / 2, (i + 1) * w / 2), i * w + k);
  }
  assert.deepEqual(split, walk);
});

test("a short incoming edge can require braking on the preceding edge", () => {
  const plan = approaches[0], line = Float32Array.of(28, 3344, 0, 7, 3342, 21.1);
  const stop = stopAt(plan, line);
  assert.ok(stop !== undefined && stop > line[5] && stop < 26);
  const clock = crossingClock(plan);
  const longest = Math.max(...plan.paths.map(p => p.length));
  assert.ok((clock.cycle - clock.finish - 1) * 1.32 > longest + 2);
});

test("a whole crossing has one light, queues remain on the pavement and cross in both directions", async t => {
  // A second ordinary signal is closer to the right kerb than the centre
  // of the junction. Test the same loader and one-metre raster as the game.
  const plan = approaches[0];
  const netData = {
    nodes: [[-15.61, 0, 3351.49], [45, 0, 3330]], signals: [0, 1], edges: [],
    terrain: { ...bounds, w: 2, h: 2, step: 240, min: 12, max: 12 },
    walk: bounds, tops: { ...bounds, step: 1 }
  };
  const walk = new Uint8Array(w * h).fill(WALK);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = x0 + i + 0.5, z = z0 + j + 0.5;
    if (plan.paths.some(p => inCrossing(p, x, z, 0.25, 1.32))) walk[j * w + i] = 0;
  }
  const files: Record<string, Uint8Array> = {
    "terrain.bin": new Uint8Array(8), "walk.bin": walk, "tops.bin": new Uint8Array(w * h)
  };
  t.mock.method(globalThis, "fetch", async (url: string) => {
    const name = url.split("/").at(-1)!;
    return { json: () => netData, arrayBuffer: () => files[name].slice().buffer };
  });
  const old = await Net.load("city");
  assert.equal(old.surveyed, false);
  assert.equal(walkLines(old).length, 0);
  const net = await Net.load("city", true), j = net.junctionAt(0, 3338), lines = walkLines(net);
  const fields = catchments(net, lines);
  assert.equal(j, 0);
  assert.ok(lines.length > 30);
  for (const p of plan.paths) for (const s of [0, p.length / 2, p.length])
    assert.equal(net.junctionAt(...across(p, s, 0)), j);
  for (const l of lines) {
    assert.equal(net.kind(l.x, l.z), WALK);
    assert.equal(walkDistance(fields, l.x, l.z), 1);
    assert.equal(net.kind(l.x + l.dx * l.length, l.z + l.dz * l.length), WALK);
  }
  assert.equal(net.junctionAt(45, 3330), 1);
  assert.equal(walkDistance(fields, 500, 3330), 0);
  const crowd = new Crowd(net, [{ speed: 1.38, seconds: 1.08 }], 156, 74);
  const clock = crossingClock(plan);
  // A last turning car holds both axes. Releasing it must not shorten
  // the walk, let cars restart early or change a neighbouring signal.
  const car = net.junctions[j], other = net.junctions[1].shift;
  net.time = clock.enter - 0.02 - car.shift + clock.cycle;
  for (let k = 0; k < 80; k++) {
    net.holdCrossings(0.05, () => true);
    net.time += 0.05;
    assert.equal(net.walks(j, 0), 0);
    assert.equal(net.state(j, car.axis), 0);
    assert.equal(net.state(j, car.axis + Math.PI / 2), 0);
  }
  assert.equal(net.junctions[1].shift, other);
  net.holdCrossings(0.05, () => false);
  net.time += 0.05;
  assert.equal(net.walks(j, 0), 2);
  net.time += clock.finish - clock.enter - 0.05;
  assert.equal(net.walks(j, 0), 2);
  net.time += 0.05;
  assert.equal(net.walks(j, 0), 1);
  net.time = clock.cycle - 1.02 - car.shift + clock.cycle;
  for (let k = 0; k < 30; k++) {
    net.clearCrossings(0.05, id => id === j);
    net.time += 0.05;
    assert.equal(net.walks(j, 0), 1);
    assert.equal(net.state(j, car.axis), 0);
  }
  net.clearCrossings(0.05, () => false);
  net.time += 0.05;
  assert.equal(net.walks(j, 0), 0);
  assert.equal(net.state(j, car.axis), 0);
  net.time += 1;
  assert.equal(net.state(j, car.axis), 2);
  net.time = clock.enter - 3 - car.shift + clock.cycle;
  let entered = 0, next = 0, forward = false, reverse = false, peak = 0;
  const onRoad = new Set<number>();
  for (let frame = 0; frame < 20 * (clock.cycle + 18); frame++) {
    const state = net.walks(j, 0);
    crowd.update(18, 3358, 0.05);
    let count = 0;
    crowd.people.forEach((p, i) => {
      if (!p.live || net.kind(p.x, p.z) !== CROSSING) { onRoad.delete(i); return; }
      count++;
      if (!onRoad.has(i)) {
        assert.equal(state, 2, "do not enter after the green");
        if (frame < clock.cycle * 20) entered++; else next++;
        onRoad.add(i);
      }
      assert.ok(p.trip?.started);
      assert.notEqual(state, 0, "clear before cars are released");
      if (p.trip.line.dx > 0.5) forward = true;
      if (p.trip.line.dx < -0.5) reverse = true;
    });
    peak = Math.max(peak, count);
    net.time += 0.05;
  }
  assert.ok(entered > 55 && next > 8 && peak > 42 && forward && reverse, JSON.stringify({ entered, next, peak, forward, reverse }));
});

test("comparison measures block average absolute error, signed bias and adjacent contrast separately", () => {
  const source = new Uint8Array(1600 * 900 * 3), target = source.slice();
  for (let j = 0; j < 8; j++) for (let i = 0; i < 16; i++) {
    const k = 3 * (1600 * j + i);
    source.fill(120, k, k + 3); target.fill(i < 8 ? 20 : 220, k, k + 3);
  }
  const delta = difference(source, target, [0, 0, 16, 8]);
  assert.equal(delta.rgb, 100);
  assert.ok(Math.abs(delta.luma - 100) < 0.0001);
  assert.equal(delta.bias, 0);
  assert.ok(Math.abs(delta.edge - 200) < 0.0001);
  assert.equal(delta.pale, 0.5);
  assert.throws(() => difference(source, target, [0, -1, 8, 8]));
});
