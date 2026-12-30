import { facadeSignal } from "../tools/streets-facades.ts";
import { checkRules, installation, rules } from "../bake/streets/install.ts";
import { acrossDoor, approachDepth, atDoor, band, finestTriangles, insideDoor, overlapping, pavementItem } from "../bake/streets/fidelity.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { constants, crc32, deflateRawSync } from "node:zlib";
import type { Built } from "@threert/three/virtual/build";
import type { CellResult } from "../bake/city/cell-worker.ts";
import type { Building, Raster } from "../bake/city/data.ts";
import { compact, sample, terrainData } from "../bake/city/survey.ts";
import { CityStream } from "../src/stream.ts";
import { Steps, stepHeight } from "../src/terrain.ts";
import { terrainAt } from "../src/net.ts";
import { joinRoads } from "../bake/city/roads.ts";
import { readArchive, writeArchive } from "../bake/streets/archive.ts";
import { blockOf, cellsOf, StreetCache } from "../bake/streets/cache.ts";
import { corridor, coverage, districtSamples, divide, footprint, footpath, route, routeCoverage, type Segment } from "../bake/streets/coverage.ts";
import { buildingCost, expand, gains } from "../bake/streets/priority.ts";
import { assess, atPrice, requirements, select } from "../bake/streets/selection.ts";
import { trial } from "../tools/street-trial.ts";
import { interactiveWorkers, StreetRun, streetView } from "../tools/street-view.ts";
import { predict, predictShell } from "../bake/streets/predict.ts";
import { compareCell, countCell, filmBaseline, inventory, summary } from "../bake/streets/audit.ts";
import { arrivals, startPath, warm } from "../bake/streets/warm.ts";
import { area } from "../bake/streets/area.ts";
import { coreOrder, zoneBlocks } from "../bake/streets/zones.ts";
import { zoneMap } from "../src/zone-map.ts";
import { focusZones, grid, inFilm, stageAt, zoneAt, zoneCenter, zoneProgress } from "../src/zones.ts";
import { PLACES } from "../src/places.ts";
import { stops } from "../tools/street-stops.ts";
import { diskUsage } from "../bake/streets/install.ts";
import { budgets, lock } from "../bake/streets/package.ts";
import { foliage, forest, predictLeaves, readTrees, transform } from "../bake/streets/foliage.ts";
import { Readers } from "../bake/streets/unpack.ts";
import { decode, directory, encode, packCell, planes, readPages, type Page } from "../bake/streets/pack.ts";
import { serve } from "../bake/streets/server.ts";
import { ranges } from "../bake/streets/ranges.ts";
import { compressBase } from "../bake/streets/base.ts";
import { BufferAttribute, BufferGeometry } from "three/webgpu";
import { WalkStats } from "../src/walk-stats.ts";
import { approach, splitShell, StreetIO, StreetClient, StreetDemand, StreetMotion } from "../src/streets.ts";

function tmp(t: { after: (f: () => void) => void }) {
  const path = mkdtempSync(join(tmpdir(), "streets-"));
  t.after(() => rmSync(path, { recursive: true, force: true }));
  return path;
}

test("mesh reads bound concurrency, reuse exact prefixes and recover a worker slot on failures", async t => {
  const io = new StreetIO(1, 2);
  const r = io.range("http://localhost/cell/2_2"), s = io.range("http://localhost/cell/2_3");
  const calls: string[] = [];
  let active = 0, peak = 0;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    calls.push(url); peak = Math.max(peak, ++active);
    await Promise.resolve();
    active--;
    const [, offset, size] = url.match(/\/(\d+)\/(\d+)$/)!;
    if (offset === "2") return new Response(null, { status: 500 });
    if (offset === "3") return new Response(new Uint8Array(1));
    return new Response(new Uint8Array(+size).fill(+offset));
  });
  const batch = await Promise.allSettled([r(1, 20000), r(2, 14000), r(3, 14000), r(4, 20000)]);
  assert.deepEqual(batch.map(b => b.status), ["fulfilled", "rejected", "rejected", "fulfilled"]);
  assert.equal(peak, 2);
  assert.equal(io.stats.failed, 2);
  assert.equal(io.stats.active, 0);
  assert.equal((await r(1, 12000))[11999], 1);
  assert.equal(calls.length, 4);
  assert.equal(io.stats.hits, 1);
  await s(1, 12000); await r(4, 500000); await r(5, 515000);
  assert.equal(io.stats.retained, 1047000);
  await r(6, 30000);
  assert.ok(io.stats.retained <= 1024 ** 2);
  await r(1, 12000);
  assert.equal(io.stats.hits, 1);
  assert.throws(() => new StreetIO(1, 0), /budget/);
});
test("cold prefetch looks ahead on foot, is bounded at speed and resets on a jump", () => {
  const motion = new StreetMotion();
  assert.deepEqual(motion.project(20, 50, 0), { x: 20, z: 50 });
  let look = { x: 0, z: 0 };
  for (let i = 1; i <= 20; i++) look = motion.project(20 + i * 0.5, 50, 250 * i);
  assert.ok(look.x > 209 && look.x <= 210 && look.z === 50);
  assert.ok(motion.lead > 3.9 && motion.lead <= 4);
  const fast = motion.project(60, 50, 6000);
  assert.ok(fast.x <= 252);
  assert.equal(motion.lead, 5);
  assert.deepEqual(motion.project(-5020, 10, 6250), { x: -5020, z: 10 });
  assert.equal(motion.lead, 0);
});
test("a recent turn finishes visited blocks after current demand, before speculative work", () => {
  const q = new StreetDemand();
  const block = (id: string, distance: number, ahead = Infinity) => ({ id, distance, priority: distance, loaded: false, ahead });
  const old = block("old", 103), future = block("future", 104, 26), home = block("home", 0);
  q.order([block("old", 71)], 72, 0);
  assert.deepEqual(q.order([home, future, old], 72, 12_000), [home, old, future]);
  assert.deepEqual(q.order([future, old], 72, 36_000), [future]);
  q.order([home], 72, 37_000);
  assert.deepEqual(q.order([block("home", 160)], 72, 38_000), []);
  assert.deepEqual(q.order([old, future, home], -1, 39_000), []);
  assert.equal(q.order(Array(48).fill(home), 72, 40_000).length, 24);
});
test("lookahead includes the swept circle between the two endpoints", () => {
  // Both endpoints are outside the near circle of this corner.
  assert.ok(Number.isFinite(approach(-94, 26, 120, -120, 128)));
  assert.equal(approach(-120, 19, -125, 0, 128), Infinity);
  assert.equal(approach(-120, 19, 0, 0, 128), Infinity);
  assert.ok(approach(-100, 30, 180, 0, 128) < approach(-216, 30, 180, 0, 128));
});
test("compact survey keeps every half-metre sample, row edge, and empty lot", t => {
  const r: Raster = { x0: -1.5, z0: -3, step: 0.5, w: 130, h: 19,
    ground: new Uint8Array(2470), top: new Uint16Array(2470), building: new Uint32Array(2470) };
  for (let i = 0; i < r.ground.length; i++) {
    r.ground[i] = Math.floor(i / 17) % 11;
    r.building[i] = i < 130 ? 0 : 99999 + Math.floor(i / 23);
    r.top[i] = Math.floor(i / 11);
  }
  const c = compact(r), path = join(tmp(t), "archive.zst");
  assert.ok(c.ground.length < r.ground.length / 3);
  assert.equal(compact(c), c);
  writeArchive(path, c);
  const restored = readArchive<Raster>(path);
  assert.ok(restored.ground.buffer instanceof SharedArrayBuffer);
  for (let i = -1; i <= r.w; i++) for (let j = -1; j <= r.h; j++) {
    const x = r.x0 + i * r.step, z = r.z0 + j * r.step, a = sample(r, x, z), b = sample(restored, x, z);
    if (a === -1) assert.equal(b, -1);
    else for (const k of ["ground", "building", "top"] as const) assert.equal(restored[k][b], r[k][a]);
  }
});
test("walking height preserves grade breaks across bit 31 and across survey grid offsets", () => {
  const h = new Float32Array(69).fill(1.1);
  const lands = [h.subarray(0, 33), h.subarray(33)].map(heights => ({
    heights, steps: new Float32Array(2 * heights.length).fill(NaN), water: new Float32Array(heights.length),
  }));
  assert.equal(terrainData(h, lands).byteLength, h.byteLength);
  for (const k of [0, 8, 29, 31, 32, 33, 49, 64, 68]) {
    const q = k < 33 ? lands[0] : lands[1];
    q.steps.set([k / 128, 3 + k / 128], (k < 33 ? k : k - 33) * 2);
  }
  const data = terrainData(h, lands), g = new Steps(data.buffer as ArrayBuffer, h.length);
  for (const k of [0, 8, 29, 31, 32, 33, 49, 64, 68]) {
    assert.equal(g.height(k, 1, 0, 0, 1.1, 5), stepHeight(1.1, 5, 1, k / 128, 3 + k / 128));
  }
  assert.equal(g.height(9, 1, 0.4, 0.6, 1.1, 5), 1.1);
  const grids = [1, 11].map(x0 => ({ x0, z0: 0, w: 3, h: 4, step: 5, min: 0, max: 45 }));
  assert.equal(terrainAt(grids, 11, 0), grids[0]);
  assert.equal(terrainAt(grids, 11.01, 0), grids[1]);
  assert.equal(terrainAt(grids, 25, 500), grids[1]);
});
test("joining adjacent surveys shares street endpoints, without connecting an overpass to the road below", () => {
  const e = { a: 0, b: 1, pts: [0, 1, 0, 8, 1, 0], highway: "secondary", oneway: 0 };
  const a = { nodes: [[0, 1, 0], [8, 1, 0]], signals: [0], edges: [e] };
  const b = { nodes: [[8, 1.1, 0], [8, 7, 0]], signals: [0], edges: [{ ...e, pts: [8, 1.1, 0, 8, 7, 0] }] };
  const result = joinRoads([a, a, b]);
  assert.equal(result.nodes.length, 3);
  assert.deepEqual(result.signals, [0, 1]);
  assert.deepEqual(result.edges.map(e => [e.a, e.b]), [[0, 1], [1, 2]]);
});
test("street lengths cross negative cells, including diagonals and grid boundaries", () => {
  const m = new Map<string, number>();
  divide([-64, -64, 256, 256], (k, n) => m.set(k, n));
  assert.deepEqual([...m.keys()], ["-1_-1", "0_0", "1_1"]);
  assert.ok(Math.abs(m.get("0_0")! - 128 * Math.SQRT2) < 1e-8);
  divide([128, 0, 128, 100], (k, n) => { assert.equal(k, "1_0"); assert.equal(n, 100); });
  assert.ok(!footprint(0, 0, 72, k => k !== "-1_-1"));
  assert.ok(footprint(100, 100, 72, k => k !== "-1_-1"));
  assert.deepEqual(cellsOf("-1_-2").map(blockOf), Array(4).fill("-1_-2"));
  const path = route({ nodes: [[0, 0, 0], [25, 0, 0], [40, 0, 0]], edges: [
    { a: 0, b: 1, pts: [0, 0, 0, 25, 0, 0] }, { a: 1, b: 2, pts: [25, 0, 0, 40, 0, 0] },
  ] }, [[40, 0], [0, 0]]);
  assert.deepEqual(path[0], [40, 0]); assert.deepEqual(path.at(-1), [0, 0]);
});
function built(): Built {
  const steps = [0, 1].map((k) => ({ offset: k * 180, bytes: 180, clusters: k + 1, refs: (k + 1) * 4, vertices: (k + 1) * 3, triangles: k + 1, error: 1 - k }));
  const bytes = Uint8Array.from({ length: 360 }, (_, i) => (i * 19 + 3) % 256);
  for (const s of steps) {
    for (let j = 0; j < 3; j++) bytes.fill(0, s.offset + j * 32 + 28, s.offset + (j + 1) * 32);
    bytes[s.offset + 156] = 1;
    new Uint32Array(bytes.buffer, s.offset + 160, 4).set([s.vertices - 3, s.vertices - 2, 0, s.vertices - 1]);
  }
  return { record: { steps, name: "street", offset: 0, bytes: bytes.length, center: [1, 2, 3], size: [4, 5, 6], radius: 1 }, bytes };
}
function cell(x = 0, z = 0, effort: 0 | 1 | 2 = 2, tint = 42) {
  const b = built(), s = { min: [0, 0, 0], size: [4, 4, 4], vertices: 3, indices: 3, bytes: Uint8Array.from({ length: 38 }, (_, i) => i) };
  const placed = new Uint8Array(40).fill(tint);
  const r: CellResult = { near: b, far: b, leaves: b, shade: s, rays: [s, s], parts: 1, placed, counts: new Uint16Array([1]), ms: [], triangles: { near: 2, far: 2, rays: 2, shade: 1 } };
  return { data: packCell(x, z, r, "test", effort), raw: Buffer.concat([b.bytes, b.bytes, b.bytes, s.bytes, s.bytes, s.bytes, placed]) };
}
test("dining light samples are range-readable without changing the placed model stride",async t=>{
  const b=built(),s={min:[0,0,0],size:[4,4,4],vertices:3,indices:3,bytes:new Uint8Array(38)};
  const placed=new Uint8Array(40).fill(42);
  const floors=[3,7].map(columns=>({
    columns,rows:5,x:2,y:1,z:3,ux:1,uz:1,vx:-2,vz:2,
    rgba:Uint8Array.from({length:columns*5*4},(_,i)=>i*columns&255)
  }));
  const r:CellResult={near:b,far:b,shade:s,rays:[s],parts:1,placed,floors,counts:new Uint16Array([1]),ms:[],
    triangles:{near:2,far:2,rays:1,shade:1}};
  const path=join(tmp(t),"shop.cell"),data=packCell(0,0,r,"test");
  writeFileSync(path,data);
  const d=await directory(path),stats=inventory(),side=d.cell.side;
  countCell(stats,d);
  assert.equal(stats.stored,data.length);
  assert.equal(stats.layers.floor.raw,200);
  assert.equal(stats.layers.placed.raw,40);
  assert.equal(side.floors?.length,2);
  for(const [i,f] of side.floors!.entries()){
    const p=await readPages(path,d,side.offset+f.offset,4*f.rows*f.columns);
    assert.deepEqual(Array.from(p),Array.from(floors[i].rgba));
  }
  const bad=structuredClone(d);
  bad.cell.side.floors![0].columns++;
  assert.throws(()=>countCell(inventory(),bad),/street|frame/);
});
test("leaf templates reproduce a growing canopy and literal vertices, with independent seek and worker checks", async t => {
  const dir = tmp(t);
  const piece = {
    position: new Float32Array([0, 1, -1, 1, 2, 0, -1, 0, 1]),
    normal: new Float32Array([1, 0, 0, 0, -1, 0, 0, 0, -1]),
    surf: new Uint8Array(12).fill(192), paint: new Uint8Array(12).fill(62), index: new Uint32Array([0, 1, 2]),
  };
  const far = new Map([["leaf.test", piece]]), kit = foliage(far, ["leaf.test"]);
  const placed = new Uint8Array(40);
  new Float32Array(placed.buffer).set([7, 8, 9, 0, 1, 1, 1]);
  new Uint32Array(placed.buffer)[7] = 0x7744bb;
  const scene = forest(kit, placed), raw = new Uint8Array(4 * 32);
  const v = new Float32Array(raw.buffer);
  // Twice the original size around (7, 9, 9), one component off by a bit.
  v.set([7, 9, 7]); v.set([9, 11, 9], 8); v.set([5, 7, 11], 16); v.set([90, -5, 93], 24);
  raw[0] ^= 1; raw[20] = 0x41; raw[58] = 91; raw[87] = 84;
  const { table, out } = predictLeaves(raw, 4, scene);
  const bytes = Buffer.concat([table, out]), { trees, residual } = readTrees(bytes, raw.length);
  assert.equal(trees.length, 1);
  assert.equal((new DataView(out.buffer).getUint32(28, true) >>> 13) & 31, 2);
  assert.throws(() => readTrees(bytes.subarray(0, -1), raw.length), /table/);
  assert.throws(() => transform(new Uint8Array(out), 4, new Map(), trees, true), /reference/);
  assert.equal(Buffer.compare(transform(residual, 4, kit, trees, true), raw), 0);
  const frame: Page = [37, 5, raw.length, 0, crc32(raw), [4, 0, 0, 0, 5]];
  const packed = encode(raw, frame[5], 2, scene);
  frame[3] = packed.length;
  assert.throws(() => decode(packed, frame), /kit/);
  assert.deepEqual(decode(packed, frame, () => kit), raw);
  mkdirSync(join(dir, "city"));
  writeFileSync(join(dir, "city/kit.json"), JSON.stringify({ meshes: [{ name: "leaf.test" }] }));
  writeArchive(join(dir, "parts.zst"), { far });
  const readers = new Readers(dir);
  t.after(() => readers.close());
  const cut = await readers.read(new Uint8Array(packed), [frame], 40, 50);
  assert.deepEqual(cut, raw.slice(3, 53));
  piece.position[0] = 1;
  assert.throws(() => decode(packed, frame, () => kit), /verification/);
});
test("regeneration compares decoded pages and draws attention to a single changed instance", async t => {
  const dir = tmp(t), saved = cell(), fresh = cell(0, 0, 0);
  const cache = new StreetCache(dir, "test", saved.data.length);
  assert.ok(cache.put("0_0", saved.data, true));
  const result = await compareCell(cache, "0_0", fresh.data);
  assert.equal(result.raw, saved.raw.length);
  assert.equal(result.generated, fresh.data.length);
  assert.equal(result.rayTriangles, 2);
  assert.equal(result.instances, 1);
  await assert.rejects(compareCell(cache, "0_0", cell(0, 0, 0, 41).data), /Different geometry/);
  await assert.rejects(compareCell(cache, "0_0", cell(1, 0).data), /metadata/);
  assert.equal(cache.used, saved.data.length);
});
test("storage comparisons flag a partial film area and keep the same page boundaries", async t => {
  const saved = cell(0, 52), cache = new StreetCache(tmp(t), "test", saved.data.length);
  assert.ok(cache.put("0_52", saved.data, true));
  const checked = await filmBaseline(cache);
  assert.equal(checked.expected, 400);
  assert.equal(checked.complete, false);
  assert.equal(checked.cells, 1);
  assert.equal(checked.stored, saved.data.length);
  const { pages } = await cache.header("0_52");
  const compressed = pages.reduce((n, [at, , len]) => n +
    deflateRawSync(saved.raw.subarray(at, at + len), { level: 6, finishFlush: constants.Z_FULL_FLUSH }).length, 0);
  assert.equal(checked.deflateBytes, compressed);
});
test("a tiny generated street transfers without exposing a worker's allocation pool", () => {
  const { data } = cell();
  assert.ok(data.length < 4096);
  const expected = new Uint8Array(data);
  const moved = structuredClone(data, { transfer: [data.buffer] });
  assert.equal(data.byteLength, 0);
  assert.deepEqual(moved, expected);
});

test("geometry, range boundaries, ray shells and 40-byte instances round-trip exactly", async t => {
  const { raw, data } = cell(), path = join(tmp(t), "a.cell");
  writeFileSync(path, data);
  const h = await directory(path), stats = inventory();
  countCell(stats, h);
  assert.equal(stats.stored, data.length);
  assert.equal(stats.raw, raw.length);
  assert.equal(stats.layers.placed.raw, 40);
  assert.equal(stats.layers.rays.raw, 76);
  assert.equal(stats.rayTriangles, 2);
  assert.equal(summary(stats).km2, 0.004096);
  const broken = structuredClone(h);
  broken.cell.side.parts = 0;
  assert.throws(() => countCell(inventory(), broken), /totals/);
  assert.deepEqual(Buffer.from(await readPages(path, h, 0, raw.length)), raw);
  for (let i = 0; i < raw.length; i += 11) {
    const b = raw.subarray(i, i + 270);
    assert.deepEqual(Buffer.from(await readPages(path, h, i, b.length)), b);
  }
  assert.deepEqual(h.counts, [0, 1]);
  assert.equal(h.cell.side.placed + h.cell.side.offset, raw.length - 40);
  await assert.rejects(readPages(path, h, raw.length - 1, 5));
  assert.throws(() => planes(new Uint8Array(20), [1, 0, 0, 0], false));
  const bad = Buffer.from(data); bad[h.head] ^= 0x55;
  writeFileSync(path, bad);
  await assert.rejects(readPages(path, h, 0, 128));
  bad[18] ^= 0x55; writeFileSync(path, bad);
  await assert.rejects(directory(path), /Damaged/);
  writeFileSync(path, data.subarray(0, -12));
  await assert.rejects(directory(path), /Incomplete/);
});
test("cache evicts whole blocks, pins the active street, and never sacrifices the installed seed", async t => {
  const dir = tmp(t), unlock = lock(dir);
  assert.throws(() => lock(dir), /already open/);
  unlock(); lock(dir)();
  assert.throws(() => budgets(100000000001, 1));
  budgets(100000000000, 6e9);
  const cache = new StreetCache(dir, "test", 12 * 100);
  const add = (b: string, pinned: boolean) => {
    for (const id of cellsOf(b)) assert.ok(cache.put(id, new Uint8Array(100), pinned));
  };
  add("0_0", true); add("-1_-1", false); add("1_1", false);
  cache.touch(["-1_-1"]);
  add("2_2", false);
  assert.ok(cache.complete("0_0") && cache.complete("-1_-1") && cache.complete("2_2"));
  assert.ok(cellsOf("1_1").every(id => !cache.entries.has(id)));
  cache.touch(["2_2"]);
  assert.ok(!cache.room(450, new Set()));
  assert.ok(cache.complete("-1_-1"));
  assert.ok(!cache.room(100, new Set(["-1_-1"])));
  cache.touch(["2_2", "-1_-1"]);
  assert.ok(!cache.put("9_9", new Uint8Array(10), false));
  assert.equal(cache.used, cache.limit);
  assert.equal(new StreetCache(dir, "test", 1200).seed, 400);
});
test("the most recent cache visit survives a restart, with no extra index on disk", t => {
  const dir = tmp(t), before = new StreetCache(dir, "test", 800);
  for (const block of ["0_0", "1_0"]) for (const id of cellsOf(block)) {
    assert.ok(before.put(id, new Uint8Array(100), false));
    const age = block === "0_0" ? 100 : 200;
    utimesSync(before.entries.get(id)!.path, age, age);
  }
  const session = new StreetCache(dir, "test", 800);
  session.touch(["0_0"]);
  session.saveVisits();
  const next = new StreetCache(dir, "test", 800);
  assert.ok(next.room(300, new Set()));
  assert.ok(next.complete("0_0"));
  assert.ok(!next.complete("1_0"));
});

test("base meshes preserve unaligned reads across compact steps, including worker transfers", async t => {
  const dir = tmp(t), segment = 4096 * 32, bytes = new Uint8Array(segment * 2);
  const words = new Uint32Array(bytes.buffer);
  for (let i = 0; i < words.length; i++) if (i % 8 !== 7) words[i] = Math.imul(i % 1608, 0x9e3779b1);
  const mesh = { offset: 0, steps: [2, 0, 4096, 0, 0, 0, segment, 1, 0, 8192, 0, 0, segment, segment] };
  writeFileSync(join(dir, "world.json"), JSON.stringify({ districts: [{ mesh, rays: { bytes: 0 } }] }));
  writeFileSync(join(dir, "index.bin"), "");
  writeFileSync(join(dir, "whole.bin"), bytes);
  await compressBase(dir, dir, "whole", 1, 1e6);
  const table = readFileSync(join(dir, "whole.pages"));
  assert.equal(table.readUInt32LE(12), 6);
  assert.equal(table.readUInt32LE(44), 6);
  const readers = new Readers(dir), file = await ranges(dir, "whole", readers.read);
  try {
    const start = 1307, end = segment + 5;
    assert.deepEqual(await file.read(start, end - start), bytes.slice(start, end));
    assert.deepEqual(await file.read(segment - 3, 7), bytes.slice(segment - 3, segment + 4));
  } finally { await file.close(); await readers.close(); }
});

function base(dir: string, name: string) {
  const data = [Buffer.from("abcde"), Buffer.from("fghij"), Buffer.from("klmnop")];
  const table = new Uint32Array(9);
  const compressed = data.map((b, i) => {
    const bytes = deflateRawSync(b, { finishFlush: constants.Z_FULL_FLUSH });
    table.set([b.length, bytes.length, crc32(b)], i * 3);
    return bytes;
  });
  writeFileSync(join(dir, name + ".z"), Buffer.concat(compressed));
  writeFileSync(join(dir, name + "-table.bin"), table);
}
test("deflate cuts are seekable across flushes, with a CRC for each piece", async t => {
  const dir = tmp(t);
  base(dir, "afar");
  const file = await ranges(dir, "afar");
  try {
    assert.equal(Buffer.from(await file.read(2, 11)).toString(), "cdefghijklm");
    await assert.rejects(file.read(3, 18));
  } finally { await file.close(); }
  const table = join(dir, "afar-table.bin"), b = readFileSync(table);
  b[8] ^= 0xff; writeFileSync(table, b);
  const changed = await ranges(dir, "afar");
  try { await assert.rejects(changed.read(0, 3), /Corrupt/); } finally { await changed.close(); }
});
test("loopback focus exposes only complete blocks of this city and serves the exact requested bytes", async t => {
  const dir = tmp(t);
  base(dir, "afar"); base(dir, "whole");
  mkdirSync(join(dir, "city"));
  const index = JSON.stringify({ blocks: [{ x: 0, z: 0 }, { x: 1, z: 0 }], cells: [] });
  writeFileSync(join(dir, "city/index.bin"), index);
  writeFileSync(join(dir, "city/world.json"), JSON.stringify({ block: 128, cell: 64, quarters: [{ at: [0, index.length] }] }));
  const recipe = { version: 1, areas: ["area-0"], source: "test" };
  writeFileSync(join(dir, "recipe.json"), JSON.stringify(recipe));
  writeFileSync(join(dir, "streets.json"), JSON.stringify({ ...recipe, fixed: 140e6, limit: 149e6, reserve: 1e6, blocks: 2 }));
  const c = new StreetCache(dir, "test", 9e6);
  for (const id of [...cellsOf("0_0"), "2_0"]) {
    const [x, z] = id.split("_").map(Number);
    c.put(id, cell(x, z).data, true);
  }
  const empty = trial(dir, tmp(t));
  // These fixtures predate the current frontage rules. They remain
  // inspectable, but generating into them would mix two modeling versions.
  await assert.rejects(serve(dir, 1, () => {}), /modeling rules/);
  const isolated = await serve(dir, 0, () => {}, empty.path);
  try {
    assert.equal(isolated.initialCells, 0);
    const client = new StreetClient({ url: isolated.url });
    await client.focus([{ id: "0_0", distance: 0, priority: 0, loaded: false }], () => assert.fail("Served a hidden cell"));
    assert.equal(client.pending, 1);
    assert.equal(Buffer.from(await client.base("whole")(3, 7)).toString(), "defghij");
  } finally { await isolated.close(); empty.close(); }
  const s = await serve(dir, 0, () => {});
  assert.equal(s.initialCells, 5);
  try {
    const client = new StreetClient({ url: s.url }), ids: number[] = [];
    await client.focus(["0_0", "1_0", "744_456"].map(id => ({ id, distance: 0, priority: 0, loaded: false })), b => ids.push(b.x));
    assert.deepEqual(ids, [0]); assert.equal(client.pending, 1);
    assert.equal((await fetch(s.url.split("/").slice(0, 3).join("/") + "/focus/0_0/0_0/")).status, 404);
    assert.equal((await fetch(s.url + "/cell/0_0/0/999999999")).status, 416);
    assert.equal(Buffer.from(await client.cell("0_0")(92, 603)).compare(cell().raw.subarray(92, 695)), 0);
    assert.equal(Buffer.from(await client.base("whole")(3, 7)).toString(), "defghij");
  } finally { await s.close(); }
});

test("split field streams and the far side of the 16-bit index limit keep all bits", () => {
  const v = 70002, data = new Uint32Array(v * 8);
  for (let i = 0; i < v; i++) {
    const base = Math.imul(i % 37, 0x92345678);
    data.set([base, 13, 0xffffffff - base, i % 1024, 0, i * 719, i % 65537, 0], i * 8);
  }
  const raw = new Uint8Array(data.buffer);
  const packed = predict(raw, v, 0, 0, "split", false);
  assert.deepEqual(predict(packed, v, 0, 0, "split", true), raw);
  const compact = predict(raw, v, 0, 0, "compact", false);
  assert.deepEqual(predict(compact, v, 0, 0, "compact", true), raw);
  const refs = new Uint32Array([0, 1, 1, 64, 0, 65, 1023, 33, 2, 3, 65538, 0x3fffffff, 0, 4, 0xffffff, 4]);
  const stream = new Uint8Array(refs.buffer);
  const narrow = planes(stream, [0, 0, refs.length, 0, 6], false);
  assert.deepEqual(planes(narrow, [0, 0, refs.length, 0, 6], true), stream);
  const corrupt = packed.slice();
  corrupt[28] |= 1;
  assert.throws(() => predict(corrupt, v, 0, 0, "split", true), /reference/);
  for (const count of [65535, 65536]) {
    const indices = 39;
    const bytes = Uint8Array.from({ length: count * 10 + indices * (count > 65535 ? 4 : 2) }, (_, i) => (i * 59 ^ (i >> 3)) & 255);
    const c = predictShell(bytes, count, indices, false);
    assert.deepEqual(predictShell(c, count, indices, true), bytes);
    assert.throws(() => predictShell(c.subarray(0, -1), count, indices, true), /ray shape/);
  }
});
test("closing a neighborhood earns its full length, including the opposite side of the crossing", () => {
  const segments: Segment[] = [[0, 0, 8, 0]];
  const possible = new Set(["-1_-1", "-1_0", "0_-1", "0_0"]);
  const chosen = new Set(["0_0", "-1_0"]);
  const g = gains(segments, possible, chosen);
  const early = g.values.get("-1_-1")!;
  assert.ok(early > 0 && early < 8);
  chosen.add("0_-1"); g.add("0_-1");
  assert.equal(g.values.get("-1_-1"), 8);
  assert.equal(g.values.has("0_-1"), false);
  const path: [number, number][] = [[0, 0], [8, 0]];
  assert.equal(routeCoverage(path, chosen).interiorKm, 0);
  assert.deepEqual(routeCoverage(path, possible), { km: 0.008, interiorKm: 0.008, longestKm: 0.008 });
  possible.add("1_0");
  const order = [...expand(possible, chosen, new Map(), segments, new Map(), () => 15)];
  assert.deepEqual(order, ["-1_-1", "1_0"]);
});
test("out-of-order cell workers commit whole blocks in route order and release the pool on failure", async t => {
  for (const fail of [false, true]) {
    const dir = tmp(t), cache = new StreetCache(dir, "test", 2e6), committed: string[] = [];
    let release!: () => void, closed = false;
    const gate = new Promise<void>(done => { release = done; });
    const run = warm(dir, cache, ["0_0", "1_0", "2_0"], 3, cache.limit, s => committed.push(s.split(" ")[0]), "seed", () => ({
      async build(x, z) {
        if (x === 0 && z === 0) await gate;
        if (x === 3 && z === 1) release();
        if (fail && x === 2 && z === 1) return { x, z, ms: [], error: "worker error" };
        return { x, z, ms: [], bytes: cell(x, z).data };
      },
      async close() { closed = true; release(); },
    }));
    if (fail) {
      await assert.rejects(run, /worker error/);
      assert.equal(cache.entries.size, 0);
    } else {
      assert.equal((await run).cells, 12);
      assert.deepEqual(committed, ["0_0", "1_0", "2_0"]);
    }
    assert.ok(closed);
  }
});
test("warming promotes whole cached blocks, respects a tighter budget and resumes without a survey", async t => {
  const dir = tmp(t), cache = new StreetCache(dir, "test", 2e6);
  for (const b of ["-1_0", "0_0"]) for (const id of cellsOf(b)) {
    const [x, z] = id.split("_").map(Number);
    assert.ok(cache.put(id, cell(x, z).data, false));
  }
  const first = cellsOf("-1_0").reduce((n, k) => n + cache.entries.get(k)!.size, 0);
  const silent = () => {};
  const a = await warm(dir, cache, ["-1_0", "0_0", "-1_0"], 2, first + 1, silent);
  assert.deepEqual(a, { blocks: 1, cells: 0, bytes: first, skipped: 1 });
  assert.equal(cache.seed, first);
  assert.ok(cellsOf("0_0").every(id => !cache.entries.get(id)!.permanent));
  const restored = new StreetCache(dir, "test", cache.limit);
  const unchanged = await warm(dir, restored, ["-1_0", "0_0"], 1, restored.limit, silent, "free");
  assert.equal(unchanged.blocks, 0);
  assert.equal(restored.seed, first);
  const b = await warm(dir, restored, ["-1_0", "0_0"], 1, restored.used, silent);
  assert.equal(b.blocks, 1);
  assert.equal(restored.seed, restored.used);
  await assert.rejects(warm(dir, restored, [], 0, 0, silent));
});
test("a named preload can reclaim other streets while keeping the full itinerary", async t => {
  const dir = tmp(t), cache = new StreetCache(dir, "test", 1200);
  for (const block of ["0_0", "1_0", "2_0"]) for (const id of cellsOf(block))
    assert.ok(cache.put(id, new Uint8Array(100), block === "0_0"));
  assert.equal(cache.pinRoute(["0_0", "1_0", "1_0", "3_0"]), 800);
  assert.ok(!cache.room(401, new Set()));
  assert.ok(cache.complete("2_0"));
  assert.ok(cache.room(400, new Set()));
  assert.ok(!cache.complete("2_0"));
  assert.ok(cache.complete("0_0") && cache.complete("1_0"));
  assert.deepEqual(await warm(dir, cache, ["0_0", "1_0"], 1, 1200, () => {}, "route"),
    { blocks: 0, cells: 0, bytes: 0, skipped: 0 });
  assert.equal(cache.pinned.size, 0);
  const [a, b] = startPath("asakusa");
  assert.deepEqual(a, [stops.asakusa.x, stops.asakusa.z]);
  assert.ok(Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1]) - 50) < 1e-8);
  assert.throws(() => startPath("constructor"), /Choose/);
});
test("a shared boundary block is paid for once and its streets are credited only with complete surroundings", () => {
  const fixed = new Set(["0_0", "-1_0"]);
  const segments: Segment[] = [[0, 0, 8, 0], [0, 128, 6, 128]];
  assert.deepEqual(requirements(segments, new Set([...fixed, "0_-1"]), fixed), []);
  const possible = new Set([...fixed, "0_-1", "-1_-1", "0_1", "-1_1"]);
  const groups = requirements(segments, possible, fixed);
  assert.equal(groups.length, 2);
  const mb = new Map([...possible].map(id => [id, 1]));
  assert.deepEqual(select(groups, mb, new Map(), 2), new Set(["-1_-1", "0_-1"]));
  assert.equal(select(groups, mb, new Map(), 4).size, 4);
  assert.deepEqual(select(groups, mb, new Map(), 0), new Set());
  const remote = new Set(["0_0", "70_1", "71_1"]);
  const order = [...expand(remote, new Set(["0_0"]), new Map(), [], new Map(), () => 2, true)];
  assert.deepEqual(order, ["70_1", "71_1"]);
});

test("street costs assign a footprint to its owner and cap the frontage of large buildings", () => {
  const lot: Building = {
    polygons: [[new Float32Array([-232, 0, -24, 0, -24, 20, -232, 20])]], surfaces: [],
    id: 0, usage: 0, height: 36, base: 0, storeys: 12, flags: 0, hint: 0, x: 0, z: 0,
  };
  assert.deepEqual(buildingCost(lot), { id: "-1_0", perimeter: 456, front: 3000, corners: 24 });
  assert.equal(buildingCost({ ...lot, polygons: [] }), undefined);
  const small = { ...lot, height: 4, polygons: [[new Float32Array([-7, 125, -4, 125, -4, 131, -7, 131])]] };
  assert.deepEqual(buildingCost(small), { id: "-1_1", perimeter: 18, front: 72, corners: 8 });
});

test("the price cut agrees with exhaustive enumeration and the final selection respects the capacity", () => {
  const keys = ["a", "b", "c", "d", "e", "f", "g"];
  const sets = Array.from({ length: 1 << keys.length }, (_, i) => new Set(keys.filter((_, j) => i & (1 << j))));
  let seed = 382;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let t = 0; t < 40; t++) {
    const mb = new Map(keys.map(id => [id, 1 + Math.floor(random() * 10)]));
    const cost = (set: Set<string>) => [...set].reduce((n, k) => n + mb.get(k)!, 0);
    const groups = Array.from({ length: 11 }, () => ({
      ids: [...sets[1 + Math.floor(random() * (sets.length - 1))]], length: 1 + Math.floor(random() * 45),
    }));
    const price = 10 * random();
    const benefit = (s: Set<string>) => groups.reduce((sum, g) => sum + (g.ids.every(k => s.has(k)) ? g.length : 0), 0) - price * cost(s);
    const found = atPrice(groups, mb, price);
    assert.ok(Math.abs(benefit(found) - Math.max(...sets.map(benefit))) < 1e-6);
    for (const budget of [0, 3, 10, 20, 30, 100]) {
      const a = assess(groups, mb, new Map(), budget);
      const optimum = Math.max(...sets.filter(s => cost(s) <= budget).map(s => benefit(s) + price * cost(s)));
      assert.equal(cost(a.chosen), a.mb);
      assert.ok(a.mb <= budget);
      assert.ok(a.metres <= optimum + 1e-6);
      assert.ok(optimum <= a.bound + 1e-6);
    }
  }
});
test("native validation errors and early exits invalidate a benchmark with a successful exit code", () => {
  const run = new StreetRun();
  run.line('[log] street-start {"home":true}');
  assert.throws(() => run.check(), /stopped/);
  run.line('[log] street-benchmark {"ok":true,"frames":1}');
  run.check();
  assert.throws(() => run.check(null, "SIGTRAP"), /SIGTRAP/);
  assert.throws(() => run.check(9), /exit code 9/);
  const heap = new StreetRun();
  heap.line("JavaScriptCore garbage collector detected a dangling reference");
  assert.throws(() => heap.check(), /invalid heap reference/);
  run.line("[webgpu] uncaptured Validation error: In Device::create_buffer");
  assert.throws(() => run.check(), /Invalid/);
  const timeout = new StreetRun();
  timeout.line('street-benchmark {"ok":false,"frames":0}');
  assert.throws(() => timeout.check(), /Incomplete/);
});
test("bounded ray builds preserve all triangle indices and share their vertex attributes", () => {
  const g = new BufferGeometry();
  const v = new BufferAttribute(new Float32Array([1, 2, 3, 4, 5, 6, 7, 8, 9]), 3);
  g.setAttribute("position", v);
  g.setAttribute("color", v);
  assert.equal(splitShell(g)[0], g);
  for (const ArrayType of [Uint16Array, Uint32Array]) {
    const indices = new ArrayType(100001 * 3);
    for (let k = 0; k < indices.length; k++) indices[k] = (k + Math.floor(k / 3)) % 3;
    g.setIndex(new BufferAttribute(indices, 1));
    const parts = splitShell(g);
    let offset = 0;
    for (const part of parts) {
      assert.equal(part.attributes.position, v);
      assert.equal(part.attributes.color, v);
      const q = part.index!;
      assert.equal(q.count % 3, 0);
      assert.ok(q.count <= 3 * 32768);
      assert.deepEqual(q.array, indices.slice(offset, offset + q.count));
      offset += q.count;
    }
    assert.equal(offset, indices.length);
  }
});
test("disk accounting includes nested files and partial writes", t => {
  const dir = tmp(t);
  mkdirSync(join(dir, "cache"));
  writeFileSync(join(dir, "streets.json"), "{}");
  writeFileSync(join(dir, "cache", "1_0.cell.tmp.1"), Buffer.alloc(3043, 1));
  const usage = diskUsage(dir);
  assert.equal(usage.installed, 3045);
  if (usage.allocated !== null) {
    assert.ok(usage.allocated >= 0);
    assert.equal(usage.allocated % 512, 0);
  }
});
test("a walk weights missing detail by its displayed time and keeps consecutive breaks separate", () => {
  const stats = new WalkStats();
  assert.equal(stats.report(1).readyPercent, null);
  stats.sample(5, true); stats.sample(15, true);
  stats.sample(150, false); stats.sample(180, false);
  stats.sample(100, true); stats.sample(50, false);
  assert.deepEqual(stats.report(2), {
    readyPercent: 24, readyMetres: 0.24, longestMetres: 0.2, breaks: 2, unavailableMs: 380, longestBreakMs: 330,
  });
  assert.equal(stats.report(0).longestMetres, 0);
});
test("interactive concurrency reserves space for the running renderer", () => {
  assert.equal(interactiveWorkers("Apple M5", 10, 32 * 2 ** 30), 1);
  assert.equal(interactiveWorkers("Apple M3 Max", 16, 36 * 2 ** 30), 2);
  assert.equal(interactiveWorkers("PC", 16, 16 * 2 ** 30), 1);
  assert.equal(interactiveWorkers("PC", 4, 32 * 2 ** 30), 1);
  assert.equal(interactiveWorkers("PC", 16, 32 * 2 ** 30), 2);
});
test("a fresh trial copies only the starting circle and leaves both installed layers alone", t => {
  const dir = tmp(t), out = tmp(t);
  const start = [-194.67, 3293.36], cache = new StreetCache(dir, "test", 9e6);
  const ids = ["-3_25", "-3_26", "-2_25", "-2_26", "-1_25"].flatMap(cellsOf);
  assert.throws(() => trial(dir, out, start), /Missing starting block/);
  assert.throws(() => trial(dir, out, [Infinity, 0]), /Invalid/);
  assert.deepEqual(readdirSync(out), []);
  for (const id of [...ids, "0_0"]) {
    const [x, z] = id.split("_").map(Number);
    assert(cache.put(id, cell(x, z).data, x !== -6));
  }
  const first = trial(dir, out, start);
  try {
    const fork = new StreetCache(first.path, "test", 9e6, dir);
    assert.equal(fork.entries.size, 20);
    assert.equal(fork.used, fork.seed);
    for (const id of ids) assert.equal(fork.entries.get(id)?.size, cache.entries.get(id)?.size);
    assert(fork.put("1_0", cell(1, 0).data, false));
  } finally { first.close(); }
  assert.deepEqual(readdirSync(out), []);
  const untouched = new StreetCache(dir, "test", 9e6);
  assert.equal(untouched.entries.size, 21);
  assert(!untouched.entries.has("1_0"));
  assert.equal(untouched.seed, cache.seed);
  assert.equal(untouched.used, cache.used);
});

test("retiring a visual block after a jump keeps its ray parent and the next street lit", () => {
  // The camera jumps ~150 m in Shinjuku. One sibling leaves the visual
  // range (192 * 1.2) but is still in the ray range (380). Its parent
  // no longer has a coarse shell. Mock the GPU, keep the stream traversal.
  const shell = () => ({ shape: { met: true }, since: 1, lit: 2, triangles: 1, geometry: { dispose() {} } });
  const near = shell(), fallback = shell(), distant = shell();
  const visible = { read: true, distance: 131, called: true, fine: true, shown: "near",
    near: { visible: true }, side: { left: 0 }, rays: [near], shade: fallback };
  const away = { distance: 245, called: true, fine: false, shown: "far", far: {}, shade: distant };
  const group = (level: number, distance = 0) => ({ level, distance, deep: true, open: true, shell: {}, children: [], cells: [] });
  const district = group(3), quarter = { ...group(2), parent: district };
  const street = { ...group(1), parent: quarter, cells: [visible] };
  const previous = { ...group(1, 240), parent: quarter, cells: [away], open: false };
  Object.assign(quarter, { children: [street, previous] });
  Object.assign(district, { children: [quarter] });
  const stream = Object.assign(Object.create(CityStream.prototype), {
    streetsClient: {}, live: [district, quarter, street, previous], districts: [district],
    near: 72, raysTo: 100, deep: [0, 380, 800, 1200], openTo: [0, 192, 480, 1520],
    casts: 2, depth: 1, reach: 5200, last_: 5200, most_: 13e6, rayCount: 3,
    stats: { changes: 0 }, shades: new Set([near, fallback, distant]), soon: [],
    shapes: {}, traced: { withdraw() {} }, drop() {},
  });
  stream.release();
  assert.equal(away.far, undefined);
  assert.equal(away.shade, distant);
  stream.cast(true);
  assert.ok(quarter.deep && district.deep);
  assert.ok(stream.tracing(visible));
  assert.ok(distant.shape.met);
  visible.shown = "far";
  stream.cast(true);
  assert.ok(!near.shape.met && fallback.shape.met);
  // Skip the whole transition band. With no new requests the old tree
  // must still unwind from the district down to the individual cells.
  for (const s of stream.live) s.distance = 8000;
  for (let i = 0; i < 4; i++) stream.cast(true);
  assert.ok(stream.live.every((s: { deep: boolean }) => !s.deep));
  assert.equal(away.shade, undefined);
  assert.ok(!stream.shades.has(distant));
});

test("street presets keep the near and ray settings, with a common start in the player and benchmark", () => {
  const a = streetView("Apple M5", ["--street=asakusa"], {}, false);
  assert.equal(a.dots, 1920 * 1080);
  assert.equal(a.hybrid.maxRenderPixels, 480 * 270);
  assert.equal(a.preset, "performance");
  const b = streetView("", ["--street=asakusa", "--preset=balanced"], { hybrid: { renderScale: 0.6 } }, true);
  assert.deepEqual([a.startPlace.x, a.startPlace.z], b.route[0]);
  assert.equal(b.hybrid.renderScale, 0.6);
  assert.equal(b.hybrid.upscaler, "auto");
  const q = streetView("Apple M5", ["--preset=quality"], {}, false);
  assert.deepEqual(q.open, [192, 480, 1520]);
  assert.equal(q.coarse, 0.6);
  assert.equal(q.pixels, 1);
  assert.equal(q.readMiB, 512);
  assert.equal(q.memoryMiB, 2650);
  assert.equal(streetView("PC", ["--preset=quality"], {}, false).memoryMiB, 2176);
  assert.equal(streetView("PC", ["--preset=custom"], {}, false).memoryMiB, undefined);
  for (const opt of [a, b, q]) {
    for (const key of ["near", "rays", "raster"]) assert.equal(opt[key], undefined);
    for (const key of ["reflections", "globalIllumination", "reflectionRayScale"]) assert.equal(opt.hybrid[key], undefined);
  }
  assert.throws(() => streetView("", ["--street=toString"], {}, false));
  assert.throws(() => streetView("", ["--preset=offline"], {}, false));
  assert.equal(b.measurement, "window");
  assert.equal(b.benchCache, "installed");
  assert.equal(streetView("", ["--bench-cache=empty"], {}, true).benchCache, "empty");
  assert.equal(streetView("", ["--walk=turns", "--bench-cache=start"], {}, true).benchCache, "start");
  assert.throws(() => streetView("", ["--bench-cache=wrong"], {}, true));
  assert.throws(() => streetView("", ["--bench-cache=start"], {}, false));
  const v = streetView("PC", [], {}, true);
  assert.equal(v.hybrid.renderScale, 0.5);
  assert.equal(v.memoryMiB, 2176);
  assert.equal(a.memoryMiB, 2048);
  assert.equal(streetView("PC", [], { memoryMiB: 1792 }, false).memoryMiB, 1792);
  assert.equal(v.readMiB, 1024);
  assert.equal(a.readMiB, 512);
  assert.equal(a.coarse, 0.5);
  assert.deepEqual(a.open, [180, 450, 1450]);
  const fast = streetView("PC", ["--preset=performance"], {}, true);
  assert.equal(fast.hybrid.renderScale, 1 / 3);
  assert.equal(fast.hybrid.upscaler, "auto");
  assert.equal(fast.hybrid.maxRenderPixels, undefined);
  assert.equal(v.seconds, 24);
  assert.equal(v.speed, 1.75);
  assert.ok(v.route.length >= 2);
  assert.equal(streetView("", ["--bench-mode=throughput"], {}, true).measurement, "throughput");
  assert.equal(streetView("", [], { after: "ready.png" }, true).measurement, "capture");
  assert.throws(() => streetView("", ["--bench-mode=window"], { capture: {} }, true));
  assert.throws(() => streetView("", ["--bench-mode=unknown"], {}, true));
});
test("district audit picks a street in each district without consulting the installed set", () => {
  const world = { district: 512, cell: 64, districts: [{ x: -1, z: 0 }, { x: 0, z: 0 }] };
  const roads: Segment[] = [[2, 2, 4, 2], [254, 256, 258, 256], [-254, 256, -260, 256], [192, 129, 196, 129]];
  const possible = new Set(["0_0", "1_1", "-3_2"]);
  // The closest positive sample lies beyond the available block set.
  assert.deepEqual(districtSamples(world, roads, possible), [
    { district: "-1_0", id: "-5_4", x: -257, z: 256 },
    { district: "0_0", id: "3_2", x: 194, z: 129 },
  ]);
  assert.throws(() => districtSamples(world, roads, new Set(["0_0"])), /district -1_0/);
});

test("area excludes diagonal connections, distinguishes boundary margins, and is independent of block coordinates", () => {
  const grid = new Set<string>();
  for (let x = -1; x <= 1; x++) for (let z = -2; z <= 0; z++) grid.add(x + "_" + z);
  assert.deepEqual(area(grid), { km2: 0.147456, largestKm2: 0.147456, components: 1 });
  assert.deepEqual(area(grid, 72), { km2: 0.0576, largestKm2: 0.0576, components: 1 });
  assert.deepEqual(area(grid, 128), { km2: 0.016384, largestKm2: 0.016384, components: 1 });
  grid.add("2_1"); grid.add("2000_1100");
  assert.equal(area(grid).components, 3);
  assert.equal(area(grid).largestKm2, 0.147456);
  assert.equal(area(grid, 72).components, 1);
  assert.equal(area(new Set(), 128).km2, 0);
});

test("public addresses, film bounds and the compact bake use the same Shibuya center", () => {
  assert.equal(zoneAt(PLACES[0].x, PLACES[0].z), "E5");
  assert.deepEqual(zoneCenter("E5"), { x: grid.x, z: grid.z });
  assert.equal(zoneAt(-4608, -1280), "A1");
  assert.equal(zoneAt(4607.99, 7935.99), "I9");
  assert.equal(zoneAt(4608, 7935), undefined);
  assert.equal(zoneAt(0, 7936), undefined);
  assert.equal(stageAt(13, 3341), "film");
  assert.equal(stageAt(1241, 2650), "focus");
  assert.equal(stageAt(139.5, -447), "city");
  assert.equal(stageAt(-2560, 768), "focus");
  assert.equal(stageAt(2560, 768), "city");
  assert.equal(stageAt(5905, 935), "city");
  assert.throws(() => focusZones(4));
  assert.throws(() => zoneCenter("A0"));
  assert.throws(() => zoneCenter("E50"));
  const all = zoneBlocks(focusZones(9));
  assert.equal(all.size, 74 ** 2);
  assert.equal(zoneBlocks(["E5"], false).size, 64);
  assert.equal(zoneBlocks(["E5"]).size, 100);
  assert.equal(zoneBlocks(["E5", "E4"]).size, 180);
  let film = 0;
  for (let x = -256; x < 256; x++) for (let z = -128; z < 256; z++) if (inFilm(x*64, z*64)) film++;
  assert.equal(film, 400);
  const order = coreOrder(9, all);
  for (const side of [1, 3, 5, 7, 9]) {
    const selected = zoneBlocks(focusZones(side));
    assert.deepEqual(new Set(order.slice(0, selected.size)), selected);
    assert.ok(area(selected, 72).largestKm2 >= (side * 1.024) ** 2 - 1e-6);
  }
});
test("the extent clips boundary roads, excludes elevated roads and counts both directions once", t => {
  const dir = tmp(t);
  mkdirSync(join(dir, "city"), { recursive: true });
  writeFileSync(join(dir, "recipe.json"), JSON.stringify({ version: 1, areas: ["area-0"] }));
  const edges = [
    { pts: [128, 0, 198, 275, 0, 198] }, { pts: [275, 0, 198, 128, 0, 198] },
    { pts: [256, 5, 200, 500, 5, 200], up: 1 },
  ];
  writeFileSync(join(dir, "city/net.json"), JSON.stringify({ nodes: [], edges }));
  const c = coverage(dir);
  assert.deepEqual(c.extent(new Set(["1_1"])), {
    totalKm: 0.147, indexedKm: 0.128, indexedInteriorKm: 0, outsideBlocks: 1, outsideMetres: 19,
  });
});

test("named benchmarks use one survey line and the warm-up covers its full length", t => {
  const dir = tmp(t);
  mkdirSync(join(dir, "tiles/area-0"), { recursive: true });
  writeFileSync(join(dir, "recipe.json"), JSON.stringify({ version: 1, areas: ["area-0"] }));
  const ways = [
    { name: "他", pts: [0, 0, 900, 800] },
    { name: "道", pts: [4, 5, 7, 8, 9, 10] },
    { name: "道", pts: [-170, -12, -45, 0, 80, 0] },
  ];
  writeFileSync(join(dir, "tiles/area-0/walks.json"), JSON.stringify({ ways }));
  const path = footpath(dir, "道");
  assert.deepEqual(path, [[-170, -12], [-45, 0], [80, 0]]);
  const measured = routeCoverage(path, corridor(path));
  assert.ok(measured.km > 0.25);
  assert.equal(measured.km, measured.longestKm);
  assert.deepEqual(streetView("", ["--walk=道"], {}, true, dir).route, path);
  const turns = streetView("", ["--walk=turns"], {}, true);
  assert.equal(turns.route.length, 7);
  assert.equal(turns.seconds, 208);
  assert.equal(turns.waitAll, true);
  assert.throws(() => streetView("", ["--walk=道"], {}, false, dir));
  assert.throws(() => streetView("", ["--walk=unknown"], {}, true, dir));
  assert.throws(() => streetView("", ["--walk=turns", "--street=kiba"], {}, true));
});
test("the replaceable starting streets cover the whole near circle through the first 48 m", () => {
  const ready = arrivals();
  for (const { x, z, turn } of Object.values(stops)) {
    const a = (turn - 90) * Math.PI / 180;
    for (let d = 0; d <= 48; d += 0.25) {
      assert.equal(footprint(x + d * Math.cos(a), z + d * Math.sin(a), 72, id => ready.has(id)), true);
    }
  }
});

test("quality uses exclusive bands and the finest cut without summing a cluster twice", () => {
  assert.equal(band(13,3341), "film");
  assert.equal(band(1241,2650), "focusOutsideFilm");
  assert.equal(band(139,-447), "gridOutsideFocus");
  assert.equal(band(5931,1949), "outsideGrid");
  assert.equal(finestTriangles([1,20,18,12,4,0,65536, 0.5,30,33,36,12,65536,2048]), 12);
  assert.throws(() => finestTriangles([0,1,2]));
  assert.throws(() => finestTriangles([]));
});
test("a door review uses the rotated forward axis, height and lateral offset", () => {
  const door = { name: "door.service", x: 64, y: 1, z: -30, turn: -Math.PI / 2 };
  const board = { ...door, name: "prop.aboard", x: 63.15, y: 1.05, z: -29.78 };
  assert.ok(acrossDoor(door,board));
  assert.ok(!acrossDoor(door,{ ...board, x: 64.85 }));
  assert.ok(!acrossDoor(door,{ ...board, z: -29.6 }));
  assert.ok(!acrossDoor(door,{ ...board, turn: 0 }));
  assert.ok(!acrossDoor(door,{ ...board, y: 1.4 }));
});
test("a bright, flat wall need not clip and a dark, flat wall is a separate result", () => {
  const width = 64, height = 16, data = new Uint8Array(3 * width * height);
  for (let i=0; i<width*height; i++) {
    const x = i % width, value = x < 16 ? 241 : x < 32 ? 255 : x < 48 ? 122 : x % 2 ? 249 : 215;
    data.fill(value, i*3, i*3+3);
  }
  const image = { data, width, height };
  const { tiles, brightLowContrastPct, lowContrastPct, white255Pct } = facadeSignal(image,[0,0,width,height]);
  assert.deepEqual([tiles,brightLowContrastPct,lowContrastPct,white255Pct], [4,50,75,25]);
  const first = facadeSignal(image,[0,0,16,16]);
  assert.equal(first.brightLowContrastPct,100);
  assert.equal(first.white255Pct,0);
  assert.throws(() => facadeSignal(image,[0,0,63,16]));
  assert.throws(() => facadeSignal(image,[5,0,64,16]));
  assert.throws(() => facadeSignal(image,[0,0,16,16],0));
});

test("street inputs distinguish modeling changes from format changes", () => {
  const dir = mkdtempSync(join(tmpdir(), "street-rules-"));
  try {
    const recipe = { version: 1 as const, areas: ["area-0"], source: "survey", rules };
    const config = { ...recipe, fixed: 123, limit: 150, reserve: 12, blocks: 1 };
    writeFileSync(join(dir, "recipe.json"), JSON.stringify(recipe));
    writeFileSync(join(dir, "streets.json"), JSON.stringify(config));
    checkRules(installation(dir));
    assert.throws(() => checkRules({ ...recipe, rules: "other" }), /modeling rules/);
    writeFileSync(join(dir, "recipe.json"), JSON.stringify({ ...recipe, rules: "other" }));
    assert.throws(() => installation(dir), /Invalid installation/);
  } finally { rmSync(dir, { recursive: true }); }
});

test("a square distinguishes film cells from permanent blocks", () => {
  const cells = focusZones(5).map(id => zoneProgress(id));
  assert.equal(cells.reduce((n,r) => n+r.film,0), 400);
  assert.equal(cells.reduce((n,r) => n+r.blocks,0), 1600);
  assert.equal(zoneProgress("F4").installed, undefined);
  const r = zoneProgress("F4",new Set(["9_20","10_20","10_21","9_21","-1_26"]));
  assert.equal(r.installed,4);
  assert.equal(r.blocks,64);
  assert.ok(r.film>0 && r.film<r.cells);
});

test("the enlarged map clips street segments outside the 5 by 5 area", () => {
  const m = zoneMap({ terrain: { x0:-8000,z0:-6000,w:17000,h:17000,step:1,min:0,max:10 },
    edges: [{ pts:[-8000,0,3300,-7800,0,3300,-4000,0,3200,100,0,3200],
      a:0,b:1,one:0,wide:0,speed:30,lanes:1 }] },true);
  assert.ok(m.inside(1241,2650));
  assert.ok(!m.inside(200,0));
  assert.equal(m.X(0),480); assert.equal(m.Z(grid.z),480);
  assert.doesNotMatch(m.installed(new Set(["44_23"])), /d="M/);
  assert.match(m.installed(new Set(["9_21"])), /d="M/);
  assert.ok(m.svg.includes('M'+m.X(-4000)+' '+m.Z(3200)+'L'+m.X(100)));
});
test("an opposite shop's outdoor stand can take up the first metre outside a service door", () => {
  const door = { name: "door.service", x: 93.94616127, y: 15.80892, z: 3278.363597, turn: 1.53448379 };
  const stand = { name: "in.stand2", x: 95.20930481, y: 15.81726, z: 3278.588579, turn: -1.62612724, sx: 1, sz: 1,
    bounds: { center: [0, 0.85, 0.225338], size: [1.222, 1.7, 0.690676] } };
  const gap = approachDepth(door,stand)!;
  assert.ok(gap > 0.68 && gap < 0.71);
  assert.equal(approachDepth(door,{ ...stand, y: 16.9 }),undefined);
});

test("approach checks clip the sides of diagonal items and account for scaling", () => {
  const p = { name: "door.auto", x: 0, z: 0, y: 1, turn: 0 };
  const q = { ...p, name: "prop.bicycle", x: 0.75, z: 0.8, sx: 1, sz: 1, bounds: { center: [0,0,0], size:[1,1,0.2] } };
  assert.ok(Math.abs(approachDepth(p,q)! - 0.7) < 1e-7);
  assert.equal(approachDepth(p,{ ...q, sx: 0.5 }),undefined);
  assert.equal(approachDepth(p,{ ...q, turn: Math.PI/2 }),undefined);
  assert.equal(approachDepth(p,{ ...q, z: -0.4 }),undefined);
  assert.equal(approachDepth(p,{ ...q, z: -0.06 }),0);
  const depth = approachDepth(p,{ ...q, turn: Math.PI/4 })!;
  assert.ok(Math.abs(depth - (1.1-0.1*Math.SQRT2)) < 1e-6);
  const shelf = { ...q, x: 0, z: 1.8, sz: -2, bounds: { center: [0,0,0.3], size:[1,1,0.4] } };
  assert.ok(Math.abs(approachDepth(p,shelf)! - 0.8) < 1e-7);
});

test("a shelf 48 cm inside a glazed door counts even if the pavement is clear", () => {
  const p = { name: "door.auto", x: 1, z: 0, y: 6, turn: 0 };
  const shelf = { piece: "in.wall2", x: 1.32, z: -0.48, y: 6.01, turn: 0, sx:1, sz:1 };
  assert.ok(insideDoor(p,shelf));
  assert.ok(!insideDoor(p,{ ...shelf, x: 1.58 }));
  assert.ok(!insideDoor(p,{ ...shelf, z: -1.17 }));
  assert.ok(!insideDoor(p,{ ...shelf, z: 0.48 }));
  assert.ok(!insideDoor(p,{ ...shelf, y: 8.89 }));
});

test("a lift entrance 12 cm in front of a shop door counts as a conflict", () => {
  const base = { name: "door.auto", x: -0.02, z: 128.2, y: 3, turn: Math.PI/2, width: 1.73 };
  const shop = { ...base, name: "door.service", x: -0.14, z: 128.82, turn: base.turn - 2*Math.PI, width: 0.94 };
  assert.ok(overlapping(base,shop));
  assert.ok(overlapping(shop,base));
  assert.ok(!overlapping(base,base));
  assert.ok(!overlapping(base,{ ...shop, z: 129.56 }));
  assert.ok(!overlapping(base,{ ...shop, turn: 0 }));
  assert.ok(!overlapping(base,{ ...shop, y: 3.4 }));
  assert.ok(!overlapping(base,{ ...shop, x: -0.6 }));
});

test("pavement activity and the entrance path use the door's local frame", () => {
  const door = { name: "door.auto", x: -0.1, z: 128.2, y: 3, turn: Math.PI/2 };
  const bike = { ...door, name: "prop.bicycle6", x: 0.7, turn: Math.PI };
  assert.ok(pavementItem(bike.name));
  assert.ok(pavementItem("in.stand3"));
  assert.ok(!pavementItem("foot.mat"));
  assert.ok(!pavementItem("shop.awning"));
  assert.equal(atDoor(door, bike), "path");
  assert.equal(atDoor(door, { ...bike, z: 127.3 }), "side");
  assert.equal(atDoor(door, { ...bike, z: 130.4 }), "side");
  assert.equal(atDoor(door, { ...bike, y: 3.8 }), undefined);
  assert.equal(atDoor(door, { ...bike, x: -1.1 }), undefined);
  assert.equal(atDoor(door, { ...bike, x: 1.7 }), undefined);
});
