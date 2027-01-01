import assert from "node:assert/strict";
import { test } from "node:test";
import { confine } from "@threert/three/preview";
import { atlasBytes, atlasPart, atlasProgress, readParts } from "../src/atlas.ts";
import { PREVIEW_LIMIT, STREETS, type Catalogue } from "../src/preview/data.ts";
import { streetVisible } from "../src/preview/quality.ts";
import { validateCatalogue } from "../tools/web-pages.ts";
import { separation, wallDistance } from "../tools/web-distance.ts";
import { checkStreetCells, previewPiece, streetLayout } from "../tools/web-layout.ts";
import { parkedContact, PLACED_BYTES } from "../src/placement.ts";

test("a complete street has exactly one detailed surface per declared cell", () => {
  const s = { key: "street", cells: [-1, 1, 0, 1] as [number, number, number, number] };
  const first = { x: -64, z: 64 }, last = { x: 0, z: 64 };
  checkStreetCells(s, [last, first]);
  assert.throws(() => checkStreetCells(s, []), /missing/);
  assert.throws(() => checkStreetCells(s, [first, first]), /duplicate/);
  assert.throws(() => checkStreetCells(s, [last, { x: 64, z: 64 }]), /missing/);
});

test("the native layout audit allows shared models but detects relocation and missing crowns", () => {
  const native = ["tree.camphor2", "leaf.camphor2", "car.carry", "shop.case", "car.lamp"];
  const web = native.map(previewPiece);
  assert.deepEqual(web, ["tree.zelkova", "leaf.zelkova", "car.carry", "shop.case", "car.lamp"]);
  const bytes = Buffer.alloc(native.length * PLACED_BYTES);
  native.forEach((_, i) => {
    bytes.writeFloatLE(8, i * PLACED_BYTES);
    bytes.writeUInt16LE(i, i * PLACED_BYTES + 32);
  });
  const area: [number, number, number, number] = [-58, 63, -54, 70];
  const rows = streetLayout(bytes, native, -64, 64, area, true);
  assert.equal(rows.length, 4);
  assert.deepEqual(streetLayout(bytes, web, -64, 64, area), rows);
  assert.equal(streetLayout(bytes, web, 0, 64, area).length, 0);
  bytes.writeFloatLE(8.05, PLACED_BYTES);
  assert.notDeepEqual(streetLayout(bytes, web, -64, 64, area), rows);
  bytes.writeFloatLE(16, PLACED_BYTES);
  assert.equal(streetLayout(bytes, web, -64, 64, area).length, 3);
  assert.throws(() => streetLayout(bytes.subarray(1), web, -64, 64, area), /Incomplete/);
  bytes.writeUInt16LE(65535, 32);
  assert.throws(() => streetLayout(bytes, web, -64, 64, area), /Unknown/);
});

test("the parked shadow rotates an offset centre and follows both vehicle scales", () => {
  const box = { center: [0.1, 0.8, 0.2], size: [1.6, 1.8, 4] };
  const matrix = [0, 0, -2, 0, 0, 1, 0, 0, 0.5, 0, 0, 0, 10, 4, 15, 1];
  assert.deepEqual(parkedContact(box, matrix), [10.1, 14.8, 0, -1, 1.6, 1, 4, 1]);
});

test("the first frame needs street detail below the skyline, even for a night arrival", () => {
  const width = 128, height = 72, pixels = new Uint8Array(width * height * 4);
  const view = { pixels, width, height };
  assert.equal(streetVisible(view), false);
  // Detailed skyline and a smooth ground gradient are insufficient.
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    pixels[(y * width + x) * 4 + 1] = y < 32 ? x % 2 * 255 : x;
  }
  assert.equal(streetVisible(view), false);
  pixels.fill(2);
  for (let y = 32; y < 72; y++) for (let x = 16; x < 128; x += 32) {
    pixels[(y * width + x) * 4 + 1] = 26;
  }
  assert.equal(streetVisible(view), true);
  assert.equal(streetVisible({ ...view, pixels: pixels.subarray(10) }), false);
});

function example(): Catalogue {
  const resources = Array.from({ length: 5 }, (_, i) => {
    const digest = String(i).repeat(64);
    return { digest, file: "part-" + digest.slice(0, 20) + ".vgb", bytes: 7, raw: 11, codec: "zstd" as const };
  });
  return {
    version: 1,
    maps: Array.from({ length: 3 }, () => ({ size: 256, layers: 2, columns: 2, alpha: false })),
    scenes: STREETS.slice(0, 2).map(s => ({
      ...s, view: [...s.view], resources: structuredClone(resources),
      budget: { transfer: 35, unpacked: 55, gpu: 2 ** 22 },
      triangles: 2, vertices: 4, clusters: 1, bufferMiB: 1
    }))
  };
}

test("stop bounds enclose the spawn, collision margin and only the advertised detailed cells", () => {
  const keys = new Set<string>();
  for (const s of STREETS) {
    assert.ok(!keys.has(s.key));
    keys.add(s.key);
    const [x, z, u, v] = s.cells;
    const [west, north, east, south] = s.walk;
    assert.ok(west > x * 64 && north > z * 64 && east < (u + 1) * 64 && south < (v + 1) * 64);
    assert.equal(confine(s.walk, s.view[0], s.view[1], 6).state, "inside");
    assert.equal(confine(s.walk, west + 1, s.view[1], 6).state, "near");
    assert.equal(confine(s.walk, east + 10, s.view[1], 6).x, east);
  }
});

test("a long wall can be right across the street even if both corners are far away", () => {
  const b = [0, 0, 10, 10] as const;
  assert.equal(separation(b, -3, -4), 5);
  assert.equal(wallDistance(b, [-100, 13, 90, 13, 90, 33]), 3);
  assert.equal(wallDistance(b, [4, -80, 4, 92, 20, 90]), 0);
  assert.equal(wallDistance(b, [-50, 5, 40, 5, 55, 45]), 0);
  assert.ok(Math.abs(wallDistance(b, [8, 16, 16, 8, 18, 18]) - Math.sqrt(8)) < 1e-6);
});

test("no broken, oversized, or ambiguous catalogue is publishable", () => {
  validateCatalogue(example());
  const broken: ((c: Catalogue) => void)[] = [
    c => c.scenes[0].budget.transfer++,
    c => c.scenes[0].budget.gpu = PREVIEW_LIMIT.gpu + 1,
    c => c.scenes[0].resources[2].raw = 99,
    c => c.scenes[0].view[1] = 123456,
    c => c.scenes[0].resources[0].file = "../hidden.vgb",
    c => c.scenes[0].resources[1].digest = "c".repeat(64),
    c => c.scenes[0].resources[0].continuation = true,
    c => c.scenes[0].resources[1].codec = "missing" as "raw",
    c => c.scenes[0].resources[0] = c.scenes[0].resources[1],
    c => c.scenes[1].resources[3].codec = "gzip",
    c => c.scenes[1].key = c.scenes[0].key,
    c => c.scenes[1].key = "../other",
    c => c.scenes[0].triangles = 0,
    c => c.scenes[0].clusters = NaN,
    c => c.maps[0].columns = 0
  ];
  for (const change of broken) {
    const c = example();
    change(c);
    assert.throws(() => validateCatalogue(c), String(change));
  }
});

test("native atlas parts reassemble at the baked resolution, including all BC7 mips", async () => {
  assert.equal(atlasBytes(8, 2, true), (64 + 16) * 2);
  assert.equal(atlasBytes(8, 2, false), 64 * 2 * 4);
  assert.equal(atlasPart("/city/4/layers-a.bc7", 30), "/city/4/layers-a-30.bc7");
  const layout = { span: 3, sizes: { "signs.bc7": 8 } }, base = "/city/4/signs.bc7";
  const read: typeof fetch = async f => {
    const i = Number(String(f).match(/signs-(\d+)\.bc7$/)![1]);
    if (i === 0) await new Promise(r => setTimeout(r, 5));
    return new Response(Uint8Array.from([0, 1, 2, 3, 4, 5, 6, 7].slice(i * 3, i * 3 + 3)));
  };
  assert.deepEqual(await readParts(base, layout, 8, read), new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]));
  await assert.rejects(readParts(base, layout, 9, read), /layout/);
  await assert.rejects(readParts(base, layout, 8, async () => new Response("x")), /Incomplete/);
  await assert.rejects(readParts(base, layout, 8, async () => new Response("", { status: 404 })), /404/);
});

test("a stalled atlas part recovers without reloading its neighbours or counting partial bytes", async () => {
  const base = "/city/4/signs.bc7", layout = { span: 2, sizes: { "signs.bc7": 7 } };
  const calls = [0, 0, 0, 0], before = { ...atlasProgress };
  const bytes = await readParts(base, layout, 7, async path => {
    const i = Number(String(path).match(/-(\d+)\.bc7/)![1]);
    calls[i]++;
    if (i === 0 && calls[i] === 1) throw new TypeError("Failed to fetch");
    if (i === 1 && calls[i] === 1) return new Response("x");
    if (i === 1 && calls[i] === 2) return new Response("", { status: 503 });
    return new Response(Uint8Array.from([0, 1, 2, 3, 4, 5, 6].slice(i * 2, i * 2 + 2)));
  });
  assert.deepEqual(bytes, Uint8Array.of(0, 1, 2, 3, 4, 5, 6));
  assert.deepEqual(calls, [2, 3, 1, 1]);
  assert.equal(atlasProgress.completed - before.completed, 7);
  assert.equal(atlasProgress.total - before.total, 7);
});

test("atlas retries are bounded and permanent errors stop both lanes", async () => {
  const base = "/city/4/map.bin", layout = { span: 1, sizes: { "map.bin": 1 } };
  for (const [status, times] of [[404, 1], [429, 3]]) {
    let calls = 0;
    await assert.rejects(readParts(base, layout, 1, async () => { calls++; return new Response("", { status }); }), new RegExp(String(status)));
    assert.equal(calls, times);
  }
  let calls = 0;
  const before = atlasProgress.completed;
  await assert.rejects(readParts(base, { span: 1, sizes: { "map.bin": 4 } }, 4, async () => {
    if (++calls === 1) return new Response("excess");
    return new Response("x");
  }), /Incomplete/);
  assert.equal(calls, 2);
  assert.equal(atlasProgress.completed, before);
});
