import assert from "node:assert/strict";
import { test } from "node:test";
import { canopyDistance, cityBudget, districtReady, openingPool, streetFleet, streetPieces, streetWindow, vehicleMinimum } from "../src/street-budget.ts";

test("only known low headroom narrows a city, and never expands the requested pool", () => {
  const MiB = 2 ** 20, limits = { maxBufferSize: 4096 * MiB, maxStorageBufferBindingSize: 2048 * MiB };
  for (const free of [undefined, null, -1, NaN, Infinity, 2304 * MiB, 8192 * MiB]) {
    assert.deepEqual(cityBudget(2560, limits, free), { poolMiB: 2560, limited: false, occlusionCulling: true });
  }
  for (const free of [0, 1300 * MiB, 2304 * MiB - 1]) {
    assert.deepEqual(cityBudget(2560, limits, free), { poolMiB: 341, limited: true, occlusionCulling: false });
    assert.equal(cityBudget(210, limits, free).poolMiB, 210);
  }
  assert.deepEqual(cityBudget(2560, { ...limits, maxBufferSize: 128 * MiB }, 1200 * MiB),
    { poolMiB: 170, limited: true, occlusionCulling: false });
  assert.deepEqual(cityBudget(2560, { ...limits, maxBufferSize: 256 * MiB }),
    { poolMiB: 341, limited: false, occlusionCulling: false });
  assert.equal(cityBudget(2560, { ...limits, maxStorageBufferBindingSize: 128 * MiB }).poolMiB, 170);
  assert.equal(cityBudget(2560, limits, 4608 * MiB, 1800 * MiB).poolMiB, 341);
  assert.equal(cityBudget(2560, limits, 1200 * MiB, 4608 * MiB).poolMiB, 341);
  assert.equal(cityBudget(2560, limits, null, 4608 * MiB).poolMiB, 2560);
});

test("a GPU without desktop textures on a line opens a small window, whatever its pool", () => {
  assert.equal(openingPool(2560, true, false), 341);
  assert.equal(openingPool(170, true, false), 170);
  assert.equal(openingPool(2560, true, true), 2560);
  assert.equal(openingPool(2560, false, false), 2560);
  assert.deepEqual(streetWindow(openingPool(2560, true, false)), { near: 44, open: [108, 255, 630] });
  const custom = { near: 51, open: [99, 300, 750] as [number, number, number] };
  assert.deepEqual(streetWindow(341, custom), custom);
});

test("a district cannot replace detailed quarters with a flat root during a climb", () => {
  const shibuya = (distance: number, error: number) => districtReady(2048, distance, error, 2.2);
  for (const error of [Infinity, 1010, 349.7, 160.7, 73.4]) assert.equal(shibuya(780, error), false);
  assert.equal(shibuya(780, 33.4), true);
  assert.equal(shibuya(2800, 73.4), true);
  assert.equal(shibuya(7000, 1010), true);
  assert.equal(shibuya(7000, Infinity), false);
  assert.equal(districtReady(2048, 780, 60, 60), true);
});
import { canopyShadow, leafCutout, LEAF_TILE } from "../src/foliage.ts";

test("the geometry pool determines how much of the city opens together", () => {
  assert.deepEqual(streetWindow(341), { near: 44, open: [108, 255, 630] });
  assert.deepEqual(streetWindow(170), { near: 20, open: [26, 44, 110] });
  assert.deepEqual(streetWindow(2560), { near: undefined, open: undefined });
  assert.deepEqual(streetWindow(341, { near: 33, open: [88, 211, 640] }), { near: 33, open: [88, 211, 640] });
  assert.throws(() => streetWindow(NaN), RangeError);
  let prev = [0, 0, 0, 0];
  for (let n = 120; n < 1365; n++) {
    const { near, open } = streetWindow(n);
    const next = [near!, ...open!];
    assert.ok(next.every((v, i) => v >= prev[i] && (i === 0 || next[i-1] < v)));
    prev = next;
  }
});

test("a canopy keeps the standard request when it already resolves leaf clusters", () => {
  for (const kind of ["cell", "block"] as const) {
    for (const d of [0, 48, 80.5, 164, 180]) assert.equal(canopyDistance(d, 0.0029, kind), d);
    for (const d of [320, 1000, Infinity]) assert.equal(canopyDistance(d, 0.05, kind), d);
    for (const t of [0, -1, NaN]) assert.equal(canopyDistance(42, t, kind), 42);
  }
});

test("under pressure a combined crown can refine, with a bounded cost and a continuous return to normal", () => {
  const distance = 80.5, tolerance = 0.043;
  const request = canopyDistance(distance, tolerance, "cell");
  assert.ok(Math.abs(request * tolerance - 0.54) < 1e-6);
  assert.ok(canopyDistance(distance, tolerance, "block") > request);
  for (const kind of ["cell", "block"] as const) {
    for (const t of [0.001, 0.01, 0.05, 0.4]) {
      let prior = 0;
      for (let d = 1; d <= 350; d++) {
        const effective = canopyDistance(d, t, kind);
        assert.ok(prior <= effective && effective <= d);
        assert.ok(effective >= d / (kind === "cell" ? 7 : 3));
        prior = effective;
      }
      assert.ok(320 - canopyDistance(319.999, t, kind) < 0.015);
    }
  }
});

test("a shared car keeps the first usable body and wheel even away from the camera", () => {
  const levels = [2.15, 0.4, 0.0301, 0.03, 0.015, 0.012, 0.001].map(error => ({ error }));
  assert.equal(vehicleMinimum("body.sedan", levels), 4);
  assert.equal(vehicleMinimum("car.march", levels), 4);
  assert.equal(vehicleMinimum("wheel.sedan", levels), 6);
  assert.equal(vehicleMinimum("wheel.sedan", levels.slice(0, 5)), 5);
  assert.equal(vehicleMinimum("body.sedan", levels.slice(-2)), 1);
  assert.equal(vehicleMinimum("train.head", levels), 1);
});

test("a compact street reuses car shapes without dropping their placements", () => {
  const pieces = ["car.nv", "car.van", "car.march", "car.fit", "car.audi", "car.eclass",
    "car.lamp", "car.bus", "tree.oak", "glass.pane", "car.truck", "car.carry"];
  const ids = streetPieces(pieces, 170);
  assert.deepEqual(ids, [0, 0, 2, 2, 5, 5, 6, 7, 8, 9, 10, 11]);
  for (const id of ids) assert.equal(ids[id], id);
  assert.deepEqual(streetPieces(pieces, 682), pieces.map((_, i) => i));
  assert.deepEqual(streetPieces(["car.carry", "car.audi"], 170), [0, 1]);
  const available = ["nv", "audi", "march", "eclass", "eclass", "fit"].map(piece => ({ piece }));
  assert.deepEqual(streetFleet(available, 170).map(k => k.piece), ["nv", "march", "eclass", "eclass"]);
  assert.equal(streetFleet(available, 341), available);
  assert.equal(streetFleet([{ piece: "custom" }], 170).length, 1);
  assert.deepEqual(streetFleet([], 170), []);
});

test("the world-space leaf cutout is deterministic and keeps daylight between leaves", () => {
  const data = leafCutout();
  assert.equal(data.length, LEAF_TILE ** 2);
  assert.deepEqual(data, leafCutout());
  const cover = data.filter(Boolean).length / data.length;
  assert.ok(cover > 0.5 && cover < 0.7);
});

test("canopy shadows retain whole triangles and never alter the visible tree", () => {
  const full = Uint32Array.from({ length: 3 * 40000 }, (_, i) => i);
  const small = full.subarray(0, 3 * 7600);
  assert.equal(canopyShadow(small), small);
  const shade = canopyShadow(full);
  assert.equal(shade.length, 3 * 12000);
  for (let i = 0; i < shade.length; i += 3) {
    assert.ok(shade[i] % 3 === 0 && (!i || shade[i] > shade[i - 1]));
    assert.equal(shade[i] + 1, shade[i + 1]);
    assert.equal(shade[i] + 2, shade[i + 2]);
  }
  assert.ok(full.every((v, i) => v === i));
});
