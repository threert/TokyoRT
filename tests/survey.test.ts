import { test } from "node:test";
import assert from "node:assert/strict";
import { across, approaches, inCrossing, inSplay, markCrossings, openApproach } from "../src/crosswalks.ts";
import { mount, onObservedWall, replaceDisplays, walls, wallSurvey, type Screen } from "../src/elevations.ts";
import { surveyedBars } from "../bake/city/lanes.ts";

test("paint and walking lanes use the same widths and do not depend on the tile split", () => {
  for (const plan of approaches) {
    const [x, z, x1, z1] = plan.extent;
    const all = surveyedBars(x - 1, z - 1, Math.max(x1 - x, z1 - z) + 2);
    const small = [];
    for (let a = x - 1; a < x1; a += 8) for (let c = z - 1; c < z1; c += 8) small.push(...surveyedBars(a, c, 8));
    assert.deepEqual(small.map(q => JSON.stringify(q)).sort(), all.map(q => JSON.stringify(q)).sort());
    assert.equal(all.length, plan.lines.length + plan.paths.reduce((n, p) => n + p.bars, 0));
    let i = 0;
    for (const p of plan.paths) {
      const step = p.length / (p.bars - 1);
      assert.ok(step > p.paint && step < 2 * p.paint + 0.08);
      assert.ok(openApproach(...across(p, -2, 0), 3, 1));
      for (let j = 0; j < p.bars; j++) {
        const bar = all[i++];
        assert.ok(Math.abs(p.width * Math.hypot(1, p.skew ?? 0) - bar.l) < 0.001);
        assert.ok(inCrossing(p, ...bar.a, 0, 0.001) && inCrossing(p, ...bar.b, 0, 0.001));
        assert.ok(Math.abs((bar.b[0] - bar.a[0]) * p.dx + (bar.b[1] - bar.a[1]) * p.dz + p.width * (p.skew ?? 0)) < 0.001);
      }
    }
  }
});

test("the widened diagonal reaches the kerb and the old tree pit is outside the new pavement", () => {
  const p = approaches[0].paths[0];
  const grid = { x0: -48, z0: 3288, w: 100, h: 100 }, walk = new Uint8Array(grid.w * grid.h);
  const index = (x: number, z: number) => Math.floor(z - grid.z0) * grid.w + Math.floor(x - grid.x0);
  assert.ok(inSplay(15, 3354));
  walk[index(15, 3354)] = 1;
  walk[index(...across(p, -0.6, 0))] = 1;
  markCrossings(walk, grid, 3, 1);
  assert.equal(walk[index(...across(p, -0.6, 0))], 1);
  assert.equal(walk[index(15, 3354)], 3);
  for (let s = 1; s < p.length; s++) for (let side = -4; side <= 4; side++)
    assert.equal(walk[index(...across(p, s, side))], 3);
  const remote = Uint8Array.of(1, 2, 3, 0);
  markCrossings(remote, { x0: 0, z0: 0, w: 2, h: 2 }, 3, 1);
  assert.deepEqual([...remote], [1, 2, 3, 0]);
});

test("elevation identity follows both endpoints, the orientation and the height of the wall", () => {
  for (const w of walls) {
    const face = { x: w.from[0], z: w.from[1], tx: w.tx, tz: w.tz, w: w.width, y0: w.base, y1: w.base + 20 };
    assert.equal(wallSurvey(face), w);
    assert.equal(wallSurvey({ ...face, w: w.width / 2 }), undefined);
    assert.equal(wallSurvey({ ...face, y0: w.base + 3 }), undefined);
    assert.ok(w.bands.every(([y], i, rows) => y > (i ? rows[i - 1][0] : 0)));
    const p = mount(w, w.width / 2, 0, 0.1);
    assert.equal(onObservedWall(p.x, p.z, p.nx, p.nz), w);
    assert.equal(onObservedWall(p.x, p.z, -p.nx, -p.nz), undefined);
  }
});

test("only replace inferred screens on the observed wall, once per wall", () => {
  const front = walls[0], p = mount(front, 7.5, 20, 0);
  const old: Screen = [p.x, p.y, p.z, p.nx, p.nz, 15, 8, 0, 0.3];
  const other: Screen = [120, 15, 40, 1, 0, 10, 8, 0, 0.1];
  assert.deepEqual(replaceDisplays([other]), [other]);
  const rows = replaceDisplays([old, other, old]);
  assert.equal(rows.length, 1 + walls.filter(w => w.building === front.building).reduce((n,w) => n + (w.displays?.length ?? 0), 0));
  assert.deepEqual(replaceDisplays(rows), rows);
  assert.equal(rows[0], other);
  assert.ok(rows.some(([, y, , , , width, , , , bow]) => width > 12 && y > old[1] + 4 && bow! > 0));
});
