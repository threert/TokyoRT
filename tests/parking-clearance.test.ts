import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveParking } from "../bake/parking.ts";
import { parkingFilter } from "../src/parking.ts";
import { PLACED_BYTES } from "../src/placement.ts";

const names = ["car.carry", "car.nv", "prop.bicycle", "tree.oak", "car.lamp", "car.swift", "car.march", "prop.rack"];
const kit = names.map((name, i) => ({ name, center: [0, 1, 0], size: [[3.55, 2, 1.7], [4.5, 2, 1.8], [1.7, 1, 0.6],
  [20, 30, 20], [0.2, 0.14, 0.44], [3.8, 2, 1.4], [3.9, 2, 1.9], [2, 1, 0.4]][i] }));
type Row = [piece: number, x: number, z: number, y?: number, yaw?: number, sx?: number];
function source(x: number, ...list: Row[]) {
  const bytes = Buffer.alloc(list.length * PLACED_BYTES);
  list.forEach(([k, u, v, y = 0, yaw = 0, sx = 1], i) => {
    const at = i * PLACED_BYTES;
    [u, y, v, yaw, sx, 1, 1].forEach((n, j) => bytes.writeFloatLE(n, at + j * 4));
    bytes.writeUInt16LE(k, at + 32);
    bytes.writeUInt16LE(i + 3, at + 34);
  });
  return { x, z: -1, bytes };
}

test("a duplicate over the cell boundary loses to the owner independent of bake order", () => {
  const a = source(-1, [1, 64.4, 8], [4, 64.25, 8, 1.9]);
  const b = source(0, [1, 0.5, 8], [0, 11, 7], [1, 0.5, 8, 4]);
  const index = resolveParking(64, kit, [a, b]);
  assert.deepEqual(index, resolveParking(64, kit, [b, a]));
  assert.deepEqual(index.omit?.map(row => row.slice(0, 4)), [[-64, -64, 0, 1], [-64, -64, 1, 4]]);
  assert.deepEqual(index.spaces.map(r => r.slice(0, 4)), [[1, 0.5, 0, -56], [0, 11, 0, -57], [1, 0.5, 4, -56]]);
});

test("preserve the whole van and neighbouring bicycles and ignore the canopy above it", () => {
  const a = source(0, [0, 10, 10], [2, 9, 9], [2, 9, 8], [3, 14, 10], [7, 20, 10], [0, 20, 10]);
  const index = resolveParking(64, kit, [a]);
  assert.deepEqual(index.omit?.map(row => row[2]), [1, 5]);
  assert.equal(index.spaces.length, 1);
  const filter = parkingFilter(index, names);
  const copy = Buffer.concat([Buffer.alloc(7), a.bytes, Buffer.alloc(19)]);
  const view = new DataView(copy.buffer, copy.byteOffset + 7, a.bytes.length);
  const expected = Buffer.concat([a.bytes.subarray(0, 40), a.bytes.subarray(80, 200)]);
  assert.equal(filter(view, 0, 0), view);
  for (let i = 0; i < 2; i++) assert.deepEqual(Buffer.from(filter(view, 0, -64).buffer), expected);
  assert.deepEqual(copy.subarray(7, -19), a.bytes);
});

test("rotated and scaled cars use their actual axes and both widths after remapping", () => {
  const r = Math.PI / 2;
  const a = source(0, [5, 2, 8, 0, r], [5, 3.65, 8, 0, r], [5, 5, 8, 0, r],
    [0, 22, 6, 0, r, 1.5], [0, 22, 10, 0, r], [1, 30, 30], [1, 30, 31.76]);
  const result = resolveParking(64, kit, [a]);
  assert.deepEqual(result.omit?.map(o => o[2]), [1, 4]);
});

test("old or stale omissions never hide a changed pose, another model, or a trunk", () => {
  const b = source(0, [3, 10, 10], [0, 10, 10]);
  const index = resolveParking(64, kit, [b]);
  const row = index.omit![0];
  assert.equal(row[2], 1);
  const v = new DataView(b.bytes.buffer, b.bytes.byteOffset, b.bytes.length);
  assert.equal(parkingFilter(undefined, names)(v, 0, -64), v);
  const filter = parkingFilter({ ...index, omit: [row, row, [0, -64, 0, 3, 10, 0, 10, 0],
    [0, -64, 2, 0, 10, 0, 10, 0], [0, -64, -1, 0, 10, 0, 10, 0]] }, names);
  assert.equal(filter(v, 0, -64).byteLength, PLACED_BYTES);
  v.setFloat32(40, 10.1, true);
  assert.equal(filter(v, 0, -64), v);
  v.setFloat32(40, 10, true);
  v.setUint16(72, 1, true);
  assert.equal(filter(v, 0, -64), v);
});

test("parallel bays outrank a single conflicting car from the owning cell", () => {
  const own = source(0, [1, 1, 6, 0, Math.PI / 2]);
  const row = source(-1, [1, 65, 6], [1, 65.08, 8.5, 0, Math.PI + 0.02]);
  const index = resolveParking(64, kit, [own, row]);
  assert.deepEqual(index, resolveParking(64, kit, [row, own]));
  assert.deepEqual(index.omit?.map(o => o.slice(0, 4)), [[0, -64, 0, 1]]);
  assert.equal(index.spaces.length, 2);
});

test("blocking a car does not also remove any bicycles next to it", () => {
  const a = source(0, [0, 9, 7], [2, 9, 7.5], [7, 9, 6.1]);
  const index = resolveParking(64, kit, [a]);
  assert.deepEqual(index.spaces, []);
  assert.deepEqual(index.omit?.map(o => o[2]), [0]);
  const v = new DataView(a.bytes.buffer, a.bytes.byteOffset, a.bytes.length);
  assert.equal(parkingFilter(index, names)(v, 0, -64).byteLength, PLACED_BYTES * 2);
});
