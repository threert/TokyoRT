// Measure compressed bytes from the installed frame boundaries. A 64 m
// cell belongs to one region, even when several streets cross it.
import { constants, deflateRawSync } from "node:zlib";
import { isDeepStrictEqual } from "node:util";
import { decode, inspect, type Directory, type Unpack } from "./pack.ts";
import { blockOf, key, split, type StreetCache } from "./cache.ts";
import { PARTS } from "../../tools/areas.ts";

const layer = () => ({ raw: 0, stored: 0 });
export function inventory() {
  return {
    cells: 0, pages: 0, raw: 0, stored: 0, headers: 0, instances: 0, rayTriangles: 0,
    layers: { near: layer(), far: layer(), leaves: layer(), shade: layer(), rays: layer(), placed: layer(), floor: layer() },
  };
}
type Inventory = ReturnType<typeof inventory>;

export function countCell(stats: Inventory, d: Directory) {
  const { near, far, leaves, shade, side } = d.cell;
  let pos = 0, index = 0, disk = d.head;
  function add(kind: keyof Inventory["layers"], start: number, bytes: number) {
    if (pos !== start || !Number.isSafeInteger(bytes) || bytes < 0) throw new Error("Inconsistent street layout: " + kind);
    const group = stats.layers[kind];
    while (pos < start + bytes) {
      const page = d.pages[index++];
      if (!page || page[0] !== pos || pos + page[2] > start + bytes) throw new Error("Invalid frame boundary: " + kind);
      pos += page[2]; disk += page[3];
      group.raw += page[2]; group.stored += page[3];
    }
  }
  add("near", near.offset, near.bytes);
  add("far", far.offset, far.bytes);
  if (leaves) add("leaves", leaves.offset, leaves.bytes);
  add("shade", shade.offset, shade.bytes);
  for (const shell of side.shells) {
    add("rays", side.offset + shell.offset, shell.bytes);
    stats.rayTriangles += shell.indices / 3;
  }
  add("placed", side.offset + side.placed, side.parts * 40);
  for (const f of side.floors ?? []) add("floor", side.offset + f.offset, f.columns * f.rows * 4);
  if (pos !== side.offset + side.bytes || index !== d.pages.length || disk !== d.size) throw new Error("Invalid street totals");
  stats.cells++; stats.pages += index; stats.instances += side.parts;
  stats.raw += pos; stats.stored += disk; stats.headers += d.head;
}

export function summary(s: Inventory) {
  const km2 = s.cells * 64 ** 2 / 1e6;
  return { ...s, km2, gbPerKm2: km2 ? +(s.stored / 1e9 / km2).toFixed(5) : null };
}

/** With a decoder, read and checksum every original byte. Coalesce complete
 *  adjacent frames so even a frame larger than the target is decoded once. */
export async function inventoryOf(cache: StreetCache, blocks: Set<string>, threads: number, unpack?: Unpack) {
  const seed = inventory(), replaceable = inventory(), film = inventory();
  const ids = cache.entries.keys();
  let n = 0;
  await Promise.all(Array.from({ length: Math.min(3, threads) }, async () => {
    for (;;) {
      const { value: id, done } = ids.next();
      if (done) break;
      if (!blocks.has(blockOf(id))) throw new Error("Street outside the city: " + id);
      const d = await cache.header(id), { x, z } = d.cell;
      countCell(cache.entries.get(id)!.permanent ? seed : replaceable, d);
      if (PARTS.street.boxes.some(([a,b,c,e]) => x >= a && x <= c && z >= b && z <= e)) countCell(film, d);
      if (!unpack) continue;
      let begin = 0, size = 0;
      for (const [at, , bytes] of d.pages) {
        if (size && size + bytes > 12 * 1024 ** 2) {
          await cache.read(id, begin, size, unpack);
          begin = at; size = 0;
        }
        size += bytes;
      }
      if (size) await cache.read(id, begin, size, unpack);
      if (!(++n % 200)) console.log(n, "cells verified");
    }
  }));
  if (seed.stored !== cache.seed || seed.stored + replaceable.stored !== cache.used) throw new Error("File size changed during audit");
  if (unpack) console.log("Verified all pages of", n, "cells");
  return { seed: summary(seed), replaceable: summary(replaceable), film: summary(film) };
}

/** A player build uses a shorter compressor search. Compare the values the
 *  renderer consumes, including mesh offsets, placements and every ray shell. */
export async function compareCell(cache: StreetCache, id: string, data: Uint8Array) {
  const old = await cache.header(id), made = inspect(data);
  if (made.source !== old.source || !isDeepStrictEqual(made.cell, old.cell) ||
      !isDeepStrictEqual(made.counts, old.counts) || made.pages.length !== old.pages.length) {
    throw new Error("Regenerated cell metadata differs for " + id);
  }
  let raw = 0;
  for (const [i, page] of made.pages.entries()) {
    const [at, pos, length, stored] = page;
    if (at !== old.pages[i][0] || length !== old.pages[i][2]) throw new Error("Different mesh layout for " + id);
    const cached = await cache.read(id, at, length);
    const rawPage = decode(data.subarray(made.head + pos, made.head + pos + stored), page, cache.kit);
    if (Buffer.compare(cached, rawPage)) throw new Error(`Different geometry in ${id} at byte ${at}`);
    raw += length;
  }
  const { side } = made.cell;
  const rayTriangles = side.shells.reduce((n, q) => n + q.indices / 3, 0);
  return { id, pages: made.pages.length, raw, installed: old.size, generated: made.size, rayTriangles, instances: side.parts };
}

async function generate(dir: string, ids: string[], threads: number, interactive: boolean,
  consume: (id: string, data: Uint8Array) => Promise<void>) {
  const { Generators } = await import("./generate.ts");
  const n = Math.min(ids.length, threads), work = ids.values();
  const pool = interactive ? await Generators.open(dir, n) : new Generators(dir, n);
  try {
    await Promise.all(Array.from({ length: pool.count }, async () => {
      for (const id of work) {
        const result = await pool.build(...split(id));
        if (result.error || !result.bytes) throw new Error(result.error ?? "No generated cell " + id);
        await consume(id, result.bytes);
      }
    }));
  } finally { await pool.close(); }
}

export async function regenerate(cache: StreetCache, ids: string[], threads: number, dir = cache.dir) {
  if (!ids.length) throw new Error("Choose installed cells to compare");
  for (const id of ids) if (!cache.entries.has(id)) throw new Error("No installed cell " + id);
  const results = new Map<string, Awaited<ReturnType<typeof compareCell>>>();
  await generate(dir, ids, threads, true, async (id, data) => { results.set(id, await compareCell(cache, id, data)); });
  const ordered = ids.map(id => results.get(id)!);
  const sum = (field: "raw" | "pages" | "rayTriangles" | "instances") => ordered.reduce((n, r) => n + r[field], 0);
  return {
    matched: ordered.length, raw: sum("raw"), pages: sum("pages"),
    rayTriangles: sum("rayTriangles"), instances: sum("instances"), results: ordered,
  };
}

/** Exercise the two worker start paths with identical inputs, even where
 *  no cells have been installed. The cache belongs to a temporary directory. */
export async function compareSamples(dir: string, scratch: StreetCache, ids: string[], threads: number) {
  if (!ids.length || new Set(ids).size !== ids.length || scratch.entries.size || scratch.dir === dir)
    throw new Error("Choose distinct street samples and an empty temporary cache");
  await generate(dir, ids, threads, false, async (id, data) => {
    if (!scratch.put(id, data, true)) throw new Error("Insufficient scratch space for sample " + id);
  });
  return regenerate(scratch, ids, threads, dir);
}

/** A controlled comparison on the 400-cell film area. Both encoders
 *  get the very same uncompressed bytes with identical seek boundaries.
 *  The baseline excludes a page table. The installation includes one. */
export async function filmBaseline(cache: StreetCache) {
  const result = inventory();
  let compressed = 0, expected = 0, digest = 0;
  for (const [x0, z0, x1, z1] of PARTS.street.boxes) {
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      const id = key(x, z);
      expected++;
      if (!cache.entries.has(id)) continue;
      const entry = await cache.header(id);
      countCell(result, entry);
      for (const [at, , length] of entry.pages) {
        const raw = await cache.read(id, at, length);
        digest += raw.length;
        compressed += deflateRawSync(raw, { level: 6, finishFlush: constants.Z_FULL_FLUSH }).length;
      }
      if (!(result.cells % 25)) console.log(result.cells, "film cells compared");
    }
  }
  if (digest !== result.raw) throw new Error("Missing bytes from the film area");
  const film = summary(result);
  return { ...film, expected, complete: expected === result.cells, deflateBytes: compressed,
    deflateGBPerKm2: film.km2 ? +(compressed / 1e9 / film.km2).toFixed(5) : null,
    savedPercent: compressed ? +(100 * (1 - result.stored / compressed)).toFixed(3) : null };
}
