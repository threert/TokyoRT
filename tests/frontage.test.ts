import assert from "node:assert/strict";
import test from "node:test";
import { LOT, ROAD, WALK } from "../bake/city/data.ts";
import { entrySteps } from "../bake/city/frontage.ts";

const flat = (height: number, kind = LOT) => () => ({ height, kind });
test("a door level with the street has no steps", () => { assert.equal(entrySteps(1, 0.12, flat(0)), undefined); });
test("a door above the street has as many steps as its height asks for", () => {
  assert.equal(entrySteps(1, 0.25, flat(0))?.count, 1); assert.equal(entrySteps(2, 0.45, flat(0))?.count, 2);
  for (const rise of [0.22, 0.25, 0.3, 0.35, 0.4, 0.45]) { const s = entrySteps(1.6, rise, flat(0))!; assert.ok(s.drop >= 0.083 && s.drop <= 0.18, `${rise}: ${s.drop}`); assert.ok(Math.abs(rise - s.drop * (s.count + 1)) < 0.03); }
});
test("no step stands on the road or takes the pavement from those who pass", () => {
  assert.equal(entrySteps(1, 0.25, flat(0, ROAD)), undefined);
  assert.equal(entrySteps(1, 0.25, (_, w) => ({ height: 0, kind: w < 1 ? WALK : ROAD })), undefined);
  assert.ok(entrySteps(1, 0.25, flat(0, WALK)));
});
test("steps keep to the street where it falls along the front", () => { const s = entrySteps(1.5, 0.28, u => ({ height: u * 0.03, kind: LOT }))!; assert.ok(s && s.foot < -0.1); });
