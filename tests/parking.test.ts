import { test } from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers/promises";
import { PARKING, prefetchParking, reservations, type ParkingIndex } from "../src/parking.ts";
import { streetBoxes } from "../src/placement.ts";

const world = { pieces: ["car.nv", "car.carry", "shop.case", "car.lamp"], detail: [0, 0] };
const boxes = streetBoxes(world.pieces, [
  { name: "car.nv", center: [0.1, 0.8, 0], size: [4.4, 1.7, 1.8] },
  { name: "car.carry", center: [0, 0.7, 0], size: [3.4, 1.4, 1.6] },
  { name: "shop.case", center: [0, 0, 0], size: [0.8, 1, 1] }
], [0, 0, 2, 3]);
const index: ParkingIndex = { cells: 1, spaces: [[1, 10, 3, 20, Math.PI / 2, 1, 1.1]] };

test("parking uses the drawn replacement's centre, axes and scale", () => {
  const [space] = reservations(index, world, boxes)!;
  assert.deepEqual(space.map(n => Math.round(100 * n)), [1000, 1990, 0, -100, 220, 99, 300, 100]);
});

test("a stale or malformed parking map cannot suppress the cell fallback", () => {
  assert.equal(reservations(undefined, world, boxes), undefined);
  assert.equal(reservations({ ...index, cells: 2 }, world, boxes), undefined);
  assert.equal(reservations({ ...index, spaces: [] }, world, boxes), undefined);
  for (const piece of [1.5, 2, 3, 4, -1, NaN]) {
    assert.equal(reservations({ cells: 1, spaces: [...index.spaces, [piece, 0, 0, 0, 0, 1, 1]] }, world, boxes), undefined);
  }
});

test("street preparation can start immediately with a slow, broken or missing index", async () => {
  let respond!: (r: Response) => void;
  const address = "https://example.invalid/city/4";
  let requested = "";
  const read = prefetchParking(address, url => {
    requested = String(url);
    return new Promise(r => { respond = r; });
  });
  assert.equal(requested, address + "/" + PARKING);
  assert.equal(read(), undefined);
  respond(Response.json(index));
  const missing = prefetchParking(address, async () => new Response("missing", { status: 404 }));
  const malformed = prefetchParking(address, async () => new Response("["));
  const failed = prefetchParking(address, () => { throw new Error("offline"); });
  await setImmediate();
  assert.deepEqual(read(), index);
  assert.equal(missing(), undefined);
  assert.equal(failed(), undefined);
  assert.equal(malformed(), undefined);
});

test("an older city can still reserve its original parking spaces", async () => {
  const calls: string[] = [];
  const read = prefetchParking("https://example.invalid/city/4", async url => {
    calls.push(String(url).split("/").at(-1)!);
    return calls.length === 1 ? new Response("", { status: 404 }) : Response.json(index);
  });
  await setImmediate();
  assert.deepEqual(calls, [PARKING, "parking-v1.json"]);
  assert.deepEqual(read(), index);
});

test("a city with only blocked vehicles can have an empty reservation list", () => {
  assert.deepEqual(reservations({ cells: 1, spaces: [], omit: [[0, 0, 0, 0, 0, 0, 0, 0]] }, world, boxes), []);
});
