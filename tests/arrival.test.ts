import assert from "node:assert/strict";
import { test } from "node:test";
import { startJob } from "../src/entry.ts";
import type { Town } from "../src/town.ts";

async function arrival(refine = false) {
  const stage = { textContent: "" } as HTMLElement;
  const job = startJob({ stage }, false, refine);
  for (const phase of ["renderer", "index", "materials", "city", "traffic", "lighting", "compile", "view"]) {
    await job.phase(phase);
  }
  const city = { shadowsReady: false, refiningStreet: false, stats: { missing: 0, waiting: 0, unlit: 0 } };
  const store = { stats: { meshes: 100, resident: 100, behind: 0 } };
  let frame = 10, cars = true, resets = 0;
  const picture = { reset() { resets++; } };
  const town = { there: true, settled: true, city, store, picture, movers: { carsReady: () => cars } };
  return { city, stage, resets: () => resets, traffic: (ready: boolean) => { cars = ready; },
    wantsPicture: job.wantsPicture,
    step: (now: number, submitted = true) => job.check(town as unknown as Town, ++frame, now, submitted) };
}

test("covered streaming keeps periodic GPU feedback and requires three actual pictures before opening", async () => {
  const a = await arrival();
  assert.equal(a.wantsPicture(0), true);
  assert.equal(a.step(0), false);
  assert.equal(a.wantsPicture(749), false);
  assert.equal(a.step(749, false), false);
  assert.equal(a.wantsPicture(750), true);
  assert.equal(a.step(750), false);
  a.city.shadowsReady = true;
  assert.equal(a.step(760, false), false);
  for (const t of [770, 780, 790]) {
    assert.equal(a.wantsPicture(t), true);
    assert.equal(a.step(t), t === 790);
  }
});

test("a missing vehicle cancels the final pictures and resets the reveal check", async () => {
  const a = await arrival();
  a.city.shadowsReady = true;
  assert.equal(a.step(0), false);
  assert.equal(a.step(10), false);
  a.traffic(false);
  assert.equal(a.step(20), false);
  assert.equal(a.wantsPicture(30), false);
  a.traffic(true);
  assert.equal(a.step(30, false), false);
  for (const t of [40, 50, 60]) assert.equal(a.step(t), t === 60);
});

test("an empty upload queue is insufficient while nearby casters are still arriving", async () => {
  const a = await arrival();
  for (const t of [1, 1000, 5000, 7000]) assert.equal(a.step(t), false);
  assert.equal(a.stage.textContent, "Finishing nearby shadows");
  a.city.shadowsReady = true;
  assert.equal(a.step(7100), false);
  assert.equal(a.step(7200), false);
  assert.equal(a.step(7300), true);
});

test("the optional shadow wait is bounded and never admits an incomplete car", async () => {
  const a = await arrival();
  assert.equal(a.step(0), false);
  a.traffic(false);
  for (const t of [19000, 20000, 21000, 22000, 23000]) assert.equal(a.step(t), false);
  a.traffic(true);
  assert.equal(a.step(24000), false);
  assert.equal(a.step(25000), false);
  assert.equal(a.step(26000), true);
});

test("nearby building replacements can finish before the three qualifying frames", async () => {
  const a = await arrival(true);
  a.city.refiningStreet = a.city.shadowsReady = true;
  for (const n of [0, 10, 20]) assert.equal(a.step(n), false);
  assert.equal(a.stage.textContent, "Finishing nearby buildings");
  assert.equal(a.resets(), 0);
  a.city.refiningStreet = false;
  for (const n of [30, 40, 50]) assert.equal(a.step(n), n === 50);
  assert.equal(a.resets(), 1);
});

test("the optional building wait expires and overlaps the shadow grace period", async () => {
  for (const shade of [true, false]) {
    const a = await arrival(true);
    a.city.shadowsReady = shade;
    a.city.refiningStreet = true;
    const end = shade ? 5000 : 20000;
    for (const n of [0, 4000, end - 1]) assert.equal(a.step(n), false);
    for (const n of [end, end + 1, end + 2]) assert.equal(a.step(n), n === end + 2);
  }
});

test("a fixed-step opening can proceed while other blocks refine", async () => {
  const a = await arrival();
  a.city.refiningStreet = a.city.shadowsReady = true;
  for (const n of [0, 10, 20]) assert.equal(a.step(n), n === 20);
  assert.equal(a.resets(), 0);
});
