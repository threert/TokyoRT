import assert from "node:assert/strict";
import { test } from "node:test";
import { PLACED_BYTES, streetBoxes } from "../src/placement.ts";
import { Walls } from "../src/walls.ts";

function street(name: string, turn = 0, y = 1.4) {
  const walls = new Walls(() => 12);
  const placed = new DataView(new ArrayBuffer(PLACED_BYTES));
  for (const [k, f] of [2, 12 + y, -4, turn, 1.5, 2, 1].entries()) placed.setFloat32(k * 4, f, true);
  placed.setUint16(32, 1, true);
  walls.add("shop", [], -64, 3200, { placed, pieces: ["leaf.litter", name] });
  return walls;
}

test("a parked vehicle uses the displayed model's centre, rotation and footprint", () => {
  const pieces = ["car.carry", "car.nv", "car.lamp"];
  const kit = [
    { name: "car.carry", center: [0, 1, 0], size: [3.5, 2, 1.7] },
    { name: "car.nv", center: [0.1, 1, 0], size: [4.5, 2, 1.8] },
    { name: "car.lamp", center: [0, 1, 0], size: [5, 1, 1] }
  ];
  const boxes = streetBoxes(pieces, kit, [1, 1, 2]);
  assert.deepEqual(boxes, [kit[1], kit[1], undefined]);
  const placed = new DataView(new ArrayBuffer(PLACED_BYTES));
  for (const [k, f] of [4, 1, 6, Math.PI / 2, 1, 1, 2].entries()) placed.setFloat32(k * 4, f, true);
  const walls = new Walls(() => 1);
  walls.add("van", [], 64, -64, { pieces, placed, boxes });
  const side = { x: 64, z: -58 }, front = { x: 68, z: -62 };
  walls.move(side, 6, 0);
  walls.move(front, 0, 6);
  assert.ok(Math.abs(side.x - 65.9) < 1e-4);
  assert.ok(Math.abs(front.z + 60.65) < 1e-4);
  walls.move(side, 0, 4);
  walls.move(side, 5, 0);
  assert.ok(side.x > 70, "can walk around the back");
});

test("a shop display stops a sidestep before the eye enters the shelves", () => {
  const walls = new Walls(() => 0), pieces = ["shop.case"];
  const boxes = streetBoxes(pieces, [{ name: "shop.case", center: [0, 0.8, 0], size: [1.08, 1.6, 0.36] }]);
  const placed = new DataView(new ArrayBuffer(PLACED_BYTES));
  for (const [k, f] of [0, 0, 0, 0, 1, 1, 1].entries()) placed.setFloat32(k * 4, f, true);
  walls.add("display", [], 0, 0, { placed, pieces, boxes });
  const at = { x: -2, z: 0 };
  walls.move(at, 4, 0);
  assert.ok(Math.abs(at.x + 0.84) < 1e-4);
  placed.setFloat32(4, 3, true);
  walls.add("display", [], 0, 0, { placed, pieces, boxes });
  walls.move(at, 2, 0);
  assert.ok(at.x > 1, "an upstairs display leaves the street open");
});

test("street-level glass fills openings in an otherwise empty collision shell", () => {
  const walls = street("glass.pane"), at = { x: -62, z: 3195 };
  walls.move(at, 0, 2);
  assert.ok(Math.abs(at.z - 3195.7) < 1e-4);
  walls.move(at, 1.5, 0);
  walls.move(at, 0, 2);
  assert.ok(at.z > 3197, "can walk around the end of the pane");
  walls.retain(new Set());
  at.x = -62;
  walls.move(at, 0, -2);
  assert.ok(at.z < 3196);
});

test("scaled and rotated shopfronts stop a runner on either side, even at low frame rates", () => {
  for (const name of ["shop.pane", "glass.pane", "door.auto"]) {
    const walls = street(name, Math.PI / 2, name === "glass.pane" ? 1.4 : 0.18);
    for (const sign of [-1, 1]) {
      const at = { x: -62 + sign, z: 3195.3 };
      for (let i = 0; i < 5; i++) walls.move(at, -sign * 0.52, 0);
      assert.ok(sign * (at.x + 62) >= 0.2999);
    }
  }
});

test("trunks, posts and street cabinets obstruct the walker, upper floors and paving leave a clear path", () => {
  for (const name of ["tree.zelkova", "road.pole", "prop.vending"]) {
    const at = { x: -62, z: 3195 };
    street(name, 0, 0.1).move(at, 0, 2);
    assert.ok(at.z < 3195.65);
  }
  for (const [name, y] of [["glass.pane", 4.1], ["road.lamp", 6], ["leaf.zelkova", 0], ["road.bars4", 0.15]] as const) {
    const at = { x: -62, z: 3195 };
    street(name, 0, y).move(at, 0, 2);
    assert.ok(Math.abs(at.z - 3197) < 1e-5);
  }
});
