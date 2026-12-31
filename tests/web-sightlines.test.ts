import assert from "node:assert/strict";
import { test } from "node:test";
import type { Place } from "../src/preview/data.ts";
import { visibleFacades } from "../tools/web-sightlines.ts";

type Box = { id: number; x: number; z: number; width: number; h: number };
function survey(buildings: Box[], base = 0) {
  const at = (x: number, z: number) =>
    buildings.find(b => x >= b.x && x < b.x + 8 && Math.abs(z - b.z) <= b.width / 2);
  return {
    ground: () => base,
    topAt(x: number, z: number) { const b = at(x, z); return b ? b.h + base : 0; },
    buildingAt(x: number, z: number) { return at(x, z)?.id ?? 0; }
  };
}
const doorway: Pick<Place, "view" | "walk"> = { view: [0, 0, 90, 4, 12], walk: [-1, -1, 1, 1] };
const front: Box = { id: 1, x: 50, z: 0, width: 30, h: 12 };
const rear: Box = { id: 2, x: 300, z: 0, width: 26, h: 24 };

test("a visible wall behind a roof must rise above the nearer skyline", () => {
  assert.deepEqual(visibleFacades(survey([front, rear]), doorway), new Set([1]));
  const tower = { ...rear, h: 90 };
  assert.deepEqual(visibleFacades(survey([front, tower]), doorway), new Set([1, 2]));
  assert.deepEqual(visibleFacades(survey([front, tower], 70), doorway), new Set([1, 2]));
});

test("a long view around the corner counts even if blocked at the starting pose", () => {
  const city = survey([front, rear]);
  const shifted = { ...doorway, walk: [-1, -1, 1, 60] as Place["walk"] };
  const visible = visibleFacades(city, shifted);
  assert.ok(visible.has(rear.id));
  assert.deepEqual(visibleFacades(city, { ...shifted, view: [0, 0, 270, 8, 23] }), visible);
});

test("a tiny sliver seen from many points remains an outline", () => {
  const slit = { ...rear, width: 1, h: 7 };
  const long: Pick<Place, "view" | "walk"> = { ...doorway, walk: [-100, -1, 0, 1] };
  assert.deepEqual(visibleFacades(survey([slit]), long), new Set());
  assert.deepEqual(visibleFacades(survey([{ ...slit, width: 50 }]), long), new Set([2]));
});

test("observers inside the survey footprint cannot open a view through a wall", () => {
  const enclosure = { ...front, x: -4 };
  assert.deepEqual(visibleFacades(survey([enclosure, rear]), doorway), new Set());
  assert.deepEqual(visibleFacades(survey([{ ...rear, h: 1 }]), doorway), new Set());
});
