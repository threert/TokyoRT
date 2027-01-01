import assert from "node:assert/strict";
import { test } from "node:test";
import { thresholds } from "../bake/city/thresholds.ts";

const part = (piece: string, y = 0) => ({ piece, x: 10, y, z: -4, turn: 0, sx: 1, sz: 1 });
test("feet polish the paving before a door, most at its middle, and not that of another storey", () => {
  const use = thresholds([part("door.auto")]);
  assert.ok(use(10, 0, -3.8).walked > 0.99);
  assert.ok(use(10, 0, -2.8).walked < use(10, 0, -3.8).walked);
  assert.equal(use(10, 0, -4.5).walked, 0); // inside
  assert.equal(use(12, 0, -3.8).walked, 0);
  assert.equal(use(10, 3, -3.8).walked, 0);
});
test("an awning keeps the paving dry, and drips along its lip", () => {
  const use = thresholds([part("shop.awning", 2.6)]);
  const under = use(10, 0, -3.7), lip = use(10, 0, -3.06);
  assert.equal(under.sheltered, 1); assert.equal(under.drip, 0);
  assert.ok(lip.drip > 0.95); assert.equal(under.walked, 0);
});
test("a door that is turned has its path before it, across the edge of a cell as well", () => {
  const use = thresholds([{ ...part("door.service"), x: -0.1, z: 0, turn: Math.PI / 2 }]);
  assert.ok(use(0.1, 0, 0).walked > 0.6);
  assert.equal(use(-0.6, 0, 0).walked, 0);
});
