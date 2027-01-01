import assert from "node:assert/strict";
import { test } from "node:test";
import { joinRoads } from "../bake/city/crossings.ts";
import { Net } from "../src/net.ts";
import { Grades, packGrades, packWalk, terrainAt, terrainSamples } from "../src/survey.ts";
import { PARTS } from "../tools/areas.ts";
import { checkTokyoCoverage } from "../tools/web-coverage.ts";

const grid = { x0: 0, z0: 0, w: 2, h: 2, step: 1, min: 0, max: 25 };
const raw = {
  nodes: [], signals: [], edges: [], terrain: grid,
  walk: { x0: 0, z0: 0, w: 5, h: 2 }, tops: grid,
};
const walk = Uint8Array.of(3, 2, 1, 0, 0, 3, 1, 0, 2, 1);

test("walkway packing is lossless across uneven rows, including edits at a scramble", () => {
  // Crossings at the corners: the ground between them becomes one too.
  const walk = Uint8Array.of(3, 0, 1, 0, 3, 2, 0, 0, 1, 0, 3, 0, 0, 2, 3);
  const map = { ...raw, nodes: [[-3, 0, 3338]], signals: [0], walk: { ...raw.walk, h: 3, x0: -3, z0: 3338 } };
  const terrain = new ArrayBuffer(16), roofs = new ArrayBuffer(4);
  const full = Net.from(map, terrain, walk.slice().buffer, roofs);
  const compact = Net.from({ ...map, walkBits: 2 }, terrain, packWalk(walk).buffer, roofs);
  assert.equal(compact.walk.length, 4);
  for (let i = 0; i < walk.length; i++) {
    const x = i % 5 - 3, z = 3338 + Math.floor(i / 5);
    assert.equal(compact.kind(x, z), full.kind(x, z));
    assert.equal(compact.kind(x, z), walk[i] || 3);
  }
  assert.equal(compact.kind(-4, 3338), 0);
  assert.throws(() => packWalk(Uint8Array.of(4)), /kind/);
});

test("regional height selection follows the baker at seams and gaps", () => {
  const next = { ...grid, x0: 1, offset: 4 }, last = { ...grid, x0: 4, offset: 8 };
  const terrains = [grid, next, last];
  const t = new Float32Array([2, 2, 2, 2, 7, 7, 7, 7, 14, 14, 14, 14]);
  const net = Net.from({ ...raw, terrains }, t.buffer, walk.buffer, new ArrayBuffer(4));
  assert.equal(net.height(1, 0.5), 2);
  assert.equal(net.height(1.01, 0.5), 7);
  assert.equal(terrainAt(terrains, 3, 0), next);
  assert.equal(net.height(3.9, 0.1), 14);
  assert.equal(net.height(90, 90), 14);
  assert.throws(() => terrainSamples({ ...raw, terrains: [grid, last] }), /terrain/);
  assert.throws(() => Net.from({ ...raw, terrains }, new ArrayBuffer(16), walk.buffer, new ArrayBuffer(4)), /terrain/);
  const u = Net.from(raw, new Uint16Array(4).fill(65535).buffer, walk.buffer, new ArrayBuffer(4));
  assert.equal(u.height(0, 0), 25);
});

test("sparse grades keep both ledges and leave flat ground alone", () => {
  const q = new Float32Array(64).fill(NaN), r = new Float32Array(8).fill(NaN);
  q.set([2, 6], 62); r.set([5, 7], 0);
  const grades = packGrades([q, r]), view = new Grades(grades.buffer, 36);
  assert.equal(grades.byteLength, 24);
  assert.equal(view.height(12, grid, 0, 0.6, 0.7), 12);
  assert.equal(view.height(4, grid, 32, 0, 0), 5);
  assert.equal(view.height(9, grid, 32, 0, 0), 7);
  assert.equal(view.height(9, grid, 31, 0, 0), 6);
  assert.throws(() => new Grades(grades.buffer, 32), /grades/);
  assert.throws(() => new Grades(grades.buffer.slice(0, 5), 36), /Incomplete/);
});

test("native grid parts reconstruct without fetching the original monolithic files", async () => {
  const parts = { span: 3, sizes: { "walk.bin": 3, "terrain.bin": 16, "tops.bin": 4 } };
  const files = new Map<string, Uint8Array>();
  const height = new Float32Array([1, 2, 3, 4]);
  for (const [key, bytes] of [["walk", packWalk(walk)], ["terrain", new Uint8Array(height.buffer)], ["tops", new Uint8Array(4)]] as const) {
    for (let i = 0; i < bytes.length; i += 3) files.set("/city/" + key + "-" + i / 3 + ".bin", bytes.slice(i, i + 3));
  }
  const net = await Net.load("/city", async url => {
    if (url === "/city/net.json") return Response.json({ ...raw, walkBits: 2, parts });
    const bytes = files.get(String(url));
    assert.ok(bytes);
    return new Response(bytes.slice());
  });
  assert.equal(net.height(0.5, 0.5), 2.5);
  for (let i = 0; i < walk.length; i++) assert.equal(net.kind(i % 5, Math.floor(i / 5)), walk[i]);
});

test("road endpoints and signals survive a survey boundary without duplicate lanes", () => {
  const edge = { a: 0, b: 1, highway: "primary", oneway: 0, lanes: 2, maxspeed: 40, pts: [0, 2, 0, 1, 2, 0] };
  const a = { nodes: [[0, 2, 0], [1, 2, 0]], edges: [edge], signals: [1] };
  const b = { nodes: [[1, 2.01, 0], [2, 2, 0]], edges: [{ ...edge, pts: [1, 2, 0, 2, 2, 0] }], signals: [0, 1] };
  const combined = joinRoads([a, b, a]);
  assert.equal(combined.nodes.length, 3);
  assert.deepEqual(combined.edges.map(e => [e.a, e.b]), [[0, 1], [1, 2]]);
  assert.deepEqual(combined.signals, [1, 2]);
  assert.equal(joinRoads([a]), a);
});

test("publication rejects a partial map even when all Web entry points work", () => {
  const districts = Array.from({ length: 70 }, (_, i) => ({ x: i % 10 - 3, z: Math.floor(i / 10) - 3 }));
  const quarters = Array.from({ length: 1036 }, (_, i) => ({ x: i % 37 - 12, z: Math.floor(i / 37) - 12, at: [i, 1] }));
  const detail: number[] = [];
  for (const [a, b, c, d] of PARTS.street.boxes) for (let z = b; z <= d; z++) for (let x = a; x <= c; x++) detail.push(x, z);
  const world = { cell: 64, quarter: 512, district: 2048, districts, quarters, detail };
  const terrains = Array.from({ length: 13 }, (_, i) => ({ ...grid, offset: i * 4 }));
  const net = { ...raw, terrains, walk: { w: 18120, h: 13885 }, grades: 15, walkBits: 2 };
  assert.deepEqual(checkTokyoCoverage(world, net), { districts: 70, quarters: 1036, cells: 400, surveys: 13 });
  assert.throws(() => checkTokyoCoverage({ ...world, districts: districts.slice(0, 9) }, net), /district/);
  assert.throws(() => checkTokyoCoverage({ ...world, quarters: quarters.slice(1) }, net), /quarter/);
  assert.throws(() => checkTokyoCoverage({ ...world, detail: detail.slice(0, 104) }, net), /street cell/);
  assert.throws(() => checkTokyoCoverage(world, { ...net, terrains: undefined }), /terrain/);
});
