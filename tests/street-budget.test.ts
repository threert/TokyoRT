import assert from "node:assert/strict";
import { test } from "node:test";
import { streetFleet, streetPieces, streetWindow, vehicleMinimum } from "../src/street-budget.ts";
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
  assert.deepEqual(ids, [0, 0, 2, 2, 5, 5, 6, 7, 8, 9, 10, 10]);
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
