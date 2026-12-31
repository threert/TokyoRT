import assert from "node:assert/strict";
import { test } from "node:test";
import { startJob } from "../src/entry.ts";
import type { Town } from "../src/town.ts";

async function arrival() {
  const stage = { textContent: "" } as HTMLElement;
  const job = startJob({ stage }, false);
  for (const phase of ["renderer", "index", "materials", "city", "traffic", "lighting", "compile", "view"]) {
    await job.phase(phase);
  }
  const city = { shadowsReady: false, stats: { missing: 0, waiting: 0, unlit: 0 } };
  const store = { stats: { meshes: 100, resident: 100, behind: 0 } };
  let frame = 10, cars = true;
  const town = { there: true, settled: true, city, store, movers: { carsReady: () => cars } };
  return { city, stage, traffic: (ready: boolean) => { cars = ready; },
    step: (now: number) => job.check(town as unknown as Town, ++frame, now) };
}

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
