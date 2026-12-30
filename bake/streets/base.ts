// Seekable blocks, quarters and districts. The static index retains its original
// offsets. Store one independently verified zstd frame per mesh step or ray shape.
import { closeSync, openSync, readFileSync, readSync, renameSync, statSync, writeFileSync, writeSync } from "node:fs";
import { join } from "node:path";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { crc32 } from "node:zlib";
import { files, type BaseFile } from "./ranges.ts";
import type { PackIndex } from "@threert/three/virtual";
import { flatMesh, type Flat, type Shell } from "../../src/street-format.ts";
import { encode, maxRead, type Layout } from "./pack.ts";
import { json } from "./install.ts";
import { forest, type Forest, type Library } from "./foliage.ts";

type Part = { x: number; z: number; mesh: Flat; leaves?: Flat; rays: Shell; at?: number[] };
type World = { districts: Part[]; quarters: Part[] };
type Cut = [at: number, layout: Layout, trees?: Uint8Array];
type Task = { begin: number; cuts: Cut[]; end: number };
type Result = { begin: number; rows: Uint32Array; bytes: Uint8Array };

function describe(from: string, name: BaseFile, trees?: Map<string, Uint8Array>): Cut[] {
  const cuts: Cut[] = [];
  function mesh(m: Flat, mode: 6 | 2 | 5, placements?: Uint8Array) {
    let v = 0, c = 0, r = 0;
    for (let i = 0; i < m.steps.length; i += 7) {
      const [, nc, nv, nr, , offset] = m.steps.slice(i, i + 7);
      cuts.push([m.offset + offset, [nv-v, nc-c, nr-r, v, mode], placements]);
      v = nv; c = nc; r = nr;
    }
  }
  function part(p: Part) {
    mesh(p.mesh, 6);
    if (p.leaves) {
      const placed = trees?.get(p.x + "_" + p.z);
      mesh(p.leaves, placed?.length ? 5 : 2, placed);
    }
    if (p.rays.bytes) cuts.push([p.rays.offset, [p.rays.vertices, 0, p.rays.indices, 0, 3]]);
  }
  if (name === "kit" || name === "movers") {
    const pack = json<PackIndex>(join(from, name + ".json"));
    for (const record of pack.meshes) mesh(flatMesh(record), 6);
  } else {
    const world = json<World>(join(from, "world.json"));
    if (name === "whole") world.districts.forEach(part);
    else {
      const index = readFileSync(join(from, "index.bin"));
      for (const q of world.quarters) {
        part(q);
        if (q.at) {
          const data = JSON.parse(index.toString("utf8", q.at[0], q.at[0] + q.at[1])) as { blocks: Part[] };
          data.blocks.forEach(part);
        }
      }
    }
  }
  cuts.sort((a, b) => a[0] - b[0]);
  if (cuts[0]?.[0] !== 0) throw new Error("Use a fresh, contiguous street bake");
  return cuts;
}
function pack(file: number, task: Task, kit?: Library): Result {
  const { begin, cuts, end } = task, at = cuts[0][0], source = new Uint8Array(end - at);
  for (let i = 0; i < source.length;) {
    const n = readSync(file, source, i, source.length - i, at + i);
    if (!n) throw new Error("Short base file");
    i += n;
  }
  const rows = new Uint32Array(8 * cuts.length);
  let previous: Uint8Array | undefined, group: Forest | undefined;
  const pieces = cuts.map(([offset, layout, trees], i) => {
    const raw = source.subarray(offset - at, (cuts[i+1]?.[0] ?? end) - at);
    if (trees && trees !== previous && kit) {
      group = forest(kit, trees);
      previous = trees;
    }
    const data = encode(raw, layout, 2, group);
    const [v, c, r, first, mode] = layout;
    rows.set([raw.length, data.length, crc32(raw), mode!, v, c, r, first], 8 * i);
    return data;
  });
  const bytes = Buffer.concat(pieces);
  // A tiny final group can occupy a slice of Node's non-transferable pool.
  return { begin, rows, bytes: bytes.length === bytes.buffer.byteLength ? bytes : new Uint8Array(bytes) };
}
if (!isMainThread && workerData?.base) {
  const file = openSync(workerData.base, "r");
  parentPort!.on("message", (task: Task) => {
    const r = pack(file, task, workerData.kit);
    parentPort!.postMessage(r, [r.rows.buffer as ArrayBuffer, r.bytes.buffer as ArrayBuffer]);
  });
}

export async function compressBase(from: string, dir: string, name: BaseFile, threads: number, limit: number) {
  const start = performance.now(), source = join(from, name + ".bin"), size = statSync(source).size;
  const dest = join(dir, name + ".trt"), idx = join(dir, name + ".pages");
  const canopy = name === "afar" ? (await import("./crowns.ts")).crowns(dir) : undefined;
  const libraryBytes = canopy ? statSync(join(dir, "crowns.zst")).size : 0;
  const cuts = describe(from, name, canopy?.placements), table = new Uint32Array(8 * cuts.length);
  const jobs: Task[] = [];
  for (let i = 0; i < cuts.length;) {
    const begin = i, first = cuts[i][0];
    while (i < cuts.length) {
      const end = cuts[i+1]?.[0] ?? size;
      if (end <= cuts[i][0] || end - cuts[i][0] > maxRead) throw new Error("Invalid mesh offset in " + name);
      if (i > begin && end - first > 12e6) break;
      i++;
    }
    jobs.push({ begin, cuts: cuts.slice(begin, i), end: cuts[i]?.[0] ?? size });
  }
  if (!Number.isInteger(threads) || threads < 1 || threads > 32 || !jobs.length || !Number.isSafeInteger(limit)) throw new Error("Invalid base compression job");
  const file = openSync(dest + ".partial", "w");
  const workers = Array.from({ length: Math.min(threads, jobs.length) }, () => new Worker(import.meta.filename, { workerData: { base: source, kit: canopy?.kit } }));
  let written = 0;
  try {
    // Work is bounded by a batch of raw ranges, independent of city size.
    for (let i = 0; i < jobs.length; i += workers.length) {
      const group = jobs.slice(i, i + workers.length);
      const results = await Promise.all(group.map((job, j) => new Promise<Result>((resolve, reject) => {
        const w = workers[j];
        w.once("error", reject);
        w.once("message", r => { w.off("error", reject); resolve(r); });
        w.postMessage(job);
      })));
      for (const r of results) {
        if (written + r.bytes.length + table.byteLength + libraryBytes > limit) throw new Error("Compressed base exceeds the disk budget");
        table.set(r.rows, r.begin * 8);
        for (let j = 0; j < r.bytes.length;) j += writeSync(file, r.bytes, j);
        written += r.bytes.length;
      }
      if (i % (workers.length * 80) === 0) console.log(`${name} ${i + group.length}/${jobs.length} ranges, ${Math.round(written / 1e6)} MB`);
    }
  } finally {
    closeSync(file);
    await Promise.all(workers.map(w => w.terminate()));
  }
  writeFileSync(idx + ".partial", new Uint8Array(table.buffer));
  renameSync(dest + ".partial", dest); renameSync(idx + ".partial", idx);
  console.log(`${name} ${size} → ${written} bytes, ${cuts.length} frames, ${Math.round((performance.now() - start) / 1000)} s`);
  return written + table.byteLength + libraryBytes;
}

if (isMainThread && import.meta.main) {
  const [src, dir, threads, limit] = process.argv.slice(2);
  let room = Number(limit);
  for (const name of files) room -= await compressBase(src, dir, name, Number(threads), room);
}
