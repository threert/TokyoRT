// npm run native:audit -- city out/native/city/5 [--release]
// Check the independent native archive and actual packaged entry, without a network connection.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { closeSync, existsSync, openSync, readFileSync, readSync, statSync } from "node:fs";
import { join } from "node:path";
import { brotliDecompressSync, crc32, inflateRawSync } from "node:zlib";
import { unpack } from "../bake/bc7.ts";
import { ASTC, astcFiles, atlasBytes, readAtlas, validAstc, type AtlasParts } from "../src/atlas.ts";
import { validOpening, type File } from "../src/packed.ts";
import { CITY } from "../src/site.ts";
import { checkTokyoCoverage } from "./web-coverage.ts";
import { packWalk } from "../src/survey.ts";
import { PARKING, reservations } from "../src/parking.ts";
import { streetBoxes } from "../src/placement.ts";
import { streetPieces } from "../src/street-budget.ts";
import { parkingIndex } from "./web-parking.ts";

const [city = "city", archive = "out/native" + CITY] = process.argv.slice(2).filter(a => !a.startsWith("--"));
const read = (name: string) => readFileSync(join(archive, name));
const list: Record<string, { bytes: number; stored: number; br: boolean }> = JSON.parse(read("list.json").toString());
const decoded = (name: string) => {
  const item = list[name], file = read(name);
  assert.equal(file.byteLength, item.stored, name);
  const data = item.br ? brotliDecompressSync(file, { maxOutputLength: item.bytes || 1 }) : file;
  assert.equal(data.length, item.bytes, name);
  return data;
};

function portion(fd: number, size: number, suffix = 0) {
  const data = Buffer.allocUnsafe(size + suffix);
  for (let i = 0; i < size;) {
    const n = readSync(fd, data, i, size - i, null);
    if (!n) throw new Error("Archive ends early");
    i += n;
  }
  return data;
}

// Read in page order with the same boundaries as the HTTP range reader.
// One piece, even in a multi-gigabyte city, can be verified on its own.
function checkStream(name: string, f: File) {
  assert.ok(f && !f.in, "Expected a standalone archive for " + name);
  assert.ok(Number.isSafeInteger(f.page) && f.page > 0);
  assert.equal(f.starts.length, Math.ceil(f.pieces / f.page), name);
  const table = read(name + "-table.bin");
  assert.equal(table.length, f.pieces * 12, name);
  const original = join(name === "movers" ? archive : city, name + ".bin");
  const file = join(archive, name + ".z");
  assert.equal(statSync(original).size, f.bytes, name);
  const src = openSync(original, "r"), packed = openSync(file, "r");
  let bytes = 0, stored = 0;
  try {
    for (let i = 0; i < f.pieces; i++) {
      if (i % f.page === 0) assert.deepEqual(f.starts[i / f.page], [bytes, stored], name);
      const n = table.readUInt32LE(i * 12), m = table.readUInt32LE(i * 12 + 4);
      const data = portion(packed, m, 2);
      data[m] = 3; data[m + 1] = 0;
      const raw = inflateRawSync(data, { maxOutputLength: n || 1 });
      assert.equal(raw.length, n, name);
      assert.equal(crc32(raw), table.readUInt32LE(i * 12 + 8), name + " checksum at " + i);
      assert.ok(raw.equals(portion(src, n)), name + " source mismatch at " + i);
      bytes += n; stored += m;
    }
    assert.equal(bytes, f.bytes, name);
    assert.equal(stored, statSync(file).size, name);
    console.log(name, f.pieces, "pieces verified,", bytes, "bytes");
  } finally { closeSync(src); closeSync(packed); }
}

const program = join("web/dist", new URL(JSON.parse(readFileSync("threert.json", "utf8")).package).pathname);
const pkg = JSON.parse(readFileSync(join(program, "files.json"), "utf8")) as { files: Record<string, { bytes: number; sha256: string }> };
for (const [path, spec] of Object.entries(pkg.files)) {
  const body = readFileSync(join(program, path));
  assert.equal(body.length, spec.bytes);
  assert.equal(createHash("sha256").update(body).digest("hex"), spec.sha256, path);
}
assert.ok(readFileSync(join(program, "game.js"), "utf8").includes(CITY), "Player and city revision differ");
console.log("Native program verified for", CITY);

const checked = new Set<string>();
const net = JSON.parse(decoded("net.json").toString());
const world = JSON.parse(decoded("world.json").toString());
if (process.argv.includes("--release")) {
  console.log("Native release coverage", checkTokyoCoverage(world, net));
  // A complete grid can still point into an earlier bake with different offsets.
  const original = (name: string) => JSON.parse(readFileSync(join(city, name), "utf8"));
  const { detail: _cells, ...published } = world;
  const { detail: _local, ...source } = original("world.json");
  assert.deepEqual(published, source, "Packaged world differs from the baked index");
  const { walkBits: _bits, parts: _parts, ...roads } = net;
  assert.deepEqual(roads, original("net.json"), "Packaged network differs from the baked survey");
}
const index = readFileSync(join(city, "index.bin"));
const detail: number[] = [];
for (const { at } of world.quarters) if (at) {
  const part = JSON.parse(index.subarray(at[0], at[0] + at[1]).toString());
  for (const { x, z } of part.cells) detail.push(x, z);
}
assert.deepEqual(world.detail, detail, "Street list differs from the index");
if (process.argv.includes("--release")) assert.ok(list[PARKING], "Missing street parking index");
if (list[PARKING]) {
  const parking = JSON.parse(decoded(PARKING).toString());
  assert.deepEqual(parking, parkingIndex(city, world, index), "Parking differs from the baked placements");
  const kit = JSON.parse(readFileSync(join(city, "kit.json"), "utf8"));
  for (const pool of [341, 2560]) {
    const boxes = streetBoxes(world.pieces, kit.meshes, streetPieces(world.pieces, pool));
    const contacts = reservations(parking, world, boxes);
    assert.ok(contacts && contacts.length === parking.spaces.length && contacts.every(c => c.every(Number.isFinite)));
  }
  console.log("Parking verified", parking.spaces.length, "parked vehicles in", parking.cells, "cells");
}
assert.equal(net.walkBits, 2);
assert.ok(net.parts.span > 0 && net.parts.span <= 8 * 2 ** 20);
for (const file of ["terrain.bin", "tops.bin", "walk.bin", ...(net.grades ? ["grades.bin"] : [])]) {
  const raw = readFileSync(join(city, file));
  const expected = file === "walk.bin" ? packWalk(raw) : raw;
  const actual = await readAtlas(file, net.parts, expected.length, async path => {
    checked.add(String(path));
    return new Response(new Uint8Array(decoded(String(path))));
  });
  assert.equal(Buffer.compare(expected, actual), 0, "Survey mismatch for " + file);
  console.log(file, "verified,", actual.byteLength, "bytes");
}
for (const key of ["layers", "signs"]) {
  const name = key + ".json";
  const { size, layers, parts, packed, plain = size } = JSON.parse(decoded(name).toString()) as {
    size: number; layers: number | string[]; parts: AtlasParts; packed?: boolean | string[]; plain?: number
  };
  const source = JSON.parse(readFileSync(join(city, name), "utf8"));
  assert.equal(size, source.size);
  assert.equal(plain, size);
  assert.deepEqual(layers, source.layers);
  assert.deepEqual(packed, source.packed);
  const required = key === "layers" ? ["layers-a.bin", "layers-b.bin"] : ["signs.bin"];
  if (Array.isArray(packed)) for (const id of packed) required.push("layers-" + id + ".bc7");
  else if (packed) required.push("signs.bc7");
  assert.deepEqual(Object.keys(parts.sizes).sort(), required.sort());
  assert.ok(parts.span <= 8 * 2 ** 20);
  const count = typeof layers === "number" ? layers : layers.length;
  for (const file of Object.keys(parts.sizes)) {
    const expected = atlasBytes(size, count, file.endsWith(".bc7"));
    const data = await readAtlas(file, parts, expected, async path => {
      checked.add(String(path));
      return new Response(new Uint8Array(decoded(String(path))));
    });
    const original = join(city, file);
    const bytes = existsSync(original) ? readFileSync(original)
      : unpack(readFileSync(original.replace(/\.bin$/, ".bc7")).subarray(0, size * size * count), size, count);
    assert.equal(Buffer.compare(bytes, data), 0, "Atlas mismatch for " + file);
    console.log(file, "verified,", data.byteLength, "bytes");
  }
}
if (list[ASTC]) {
  const parts: unknown = JSON.parse(decoded(ASTC).toString());
  assert.ok(validAstc(parts), "Invalid ASTC companion");
  checked.add(ASTC);
  const hash = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");
  for (const file of astcFiles) {
    const source = readFileSync(join(city, file.replace("-astc.bin", ".bc7")));
    assert.equal(parts.source[file], hash(source), "Different source for " + file);
    const data = await readAtlas(file, parts, source.length, async path => {
      checked.add(String(path));
      return new Response(new Uint8Array(decoded(String(path))));
    });
    assert.equal(hash(data), parts.digest[file], "ASTC mismatch for " + file);
    console.log(file, "verified,", data.byteLength, "bytes");
  }
}
for (const name of Object.keys(list)) {
  if (checked.has(name)) continue;
  assert.ok(!name.includes("-astc-"), "Orphan ASTC part " + name);
  decoded(name);
}
const { version, files } = JSON.parse(read("packed.json").toString()) as { version: number; files: Record<string, File> };
assert.equal(version, 1);
const streams = ["near", "far", "side", "afar", "whole", "index", "kit", "movers"];
const opening = process.argv.find(a => a.startsWith("--opening="))?.slice("--opening=".length);
const folder = opening ?? archive;
if (opening !== undefined || existsSync(join(folder, "start.json")) || existsSync(join(folder, "start.z"))) {
  assert.ok(folder, "Pass an opening archive directory");
  const list: Parameters<typeof validOpening>[0] = JSON.parse(brotliDecompressSync(readFileSync(join(folder, "start.json"))).toString());
  assert.ok(validOpening(list, files), "Invalid opening index");
  const packed = join(folder, "start.z");
  assert.equal(list.stored, statSync(packed).size);
  assert.equal(list.cuts?.at(-1)?.[0], list.parts.length, "Missing opening cut");
  const fd = openSync(packed, "r");
  let start = 0, from = 0;
  try {
    for (const [end, to, crc] of list.cuts!) {
      const data = portion(fd, to - from, 2);
      data[data.length - 2] = 3;
      data[data.length - 1] = 0;
      const parts = list.parts.slice(start, end);
      const size = parts.reduce((sum, p) => sum + p[2], 0);
      const raw = inflateRawSync(data, { maxOutputLength: size });
      assert.equal(raw.length, size);
      assert.equal(crc32(raw), crc, "Opening cut checksum at " + from);
      let offset = 0;
      for (const [name, at, bytes] of parts) {
        assert.ok(streams.includes(name), "Unexpected opening source");
        const src = openSync(join(name === "movers" ? archive : city, name + ".bin"), "r");
        try {
          const source = Buffer.alloc(bytes);
          assert.equal(readSync(src, source, 0, bytes, at), bytes);
          assert.ok(raw.subarray(offset, offset + bytes).equals(source), name + " opening mismatch at " + at);
        } finally { closeSync(src); }
        offset += bytes;
      }
      start = end; from = to;
    }
    assert.equal(from + 2, list.stored);
    assert.deepEqual(portion(fd, 2), Buffer.from([3, 0]));
  } finally { closeSync(fd); }
  console.log("Opening verified", list.parts.length, "parts in", list.cuts!.length, "cuts");
}
for (const name of streams) checkStream(name, files[name]);
