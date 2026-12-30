import { StreetCache, cellsOf, split, blockOf } from "./cache.ts";
import { type Generated, Generators } from "./generate.ts";
import { GB, json } from "./install.ts";
import { join } from "node:path";
import { frontages } from "./frontages.ts";
import { type Point, coverage, itinerary, route, footprint, corridor, footpath } from "./coverage.ts";
import { costInputs, costs, expand } from "./priority.ts";
import { requirements, select } from "./selection.ts";
import { stops, walks } from "../../tools/street-stops.ts";

type Progress = (message: string) => void;
type Pool = Pick<Generators, "build" | "close">;
export type Ready = { blocks: number; cells: number; bytes: number; skipped: number };

/** Match the launch direction used by the player and the route benchmark. */
export function startPath(name: string): Point[] {
  if (!Object.hasOwn(stops, name)) throw new Error("Choose --street=" + Object.keys(stops).join(", "));
  const { x, z, turn } = stops[name], a = (turn - 90) * Math.PI / 180;
  return [[x, z], [x + 50 * Math.cos(a), z + 50 * Math.sin(a)]];
}

/** Include the first 48 metres along the heading of every launch point.
 *  The skin of a block just beyond the starting circle can enter the
 *  near range after a few steps. Visit each starting circle first. */
export function arrivals(dir?: string, fronts=dir ? frontages(dir) : undefined) {
  const blocks = new Set<string>();
  for (let d = 0; d <= 48; d += 8) for (const { x, z, turn } of Object.values(stops)) {
    const a = (turn - 90) * Math.PI / 180;
    footprint(x + d * Math.cos(a), z + d * Math.sin(a), 76, id => { blocks.add(id); return true; }, fronts);
  }
  // Include the reference and control views in the replaceable cache.
  const views = json<Record<string, { eye: number[] }>>(join(import.meta.dirname, "../../tools/views.json"));
  for (const { eye: [x, z] } of Object.values(views)) footprint(x, z, 74, id => { blocks.add(id); return true; }, fronts);
  if (dir) for (const name of walks) corridor(footpath(dir, name), blocks, fronts);
  return blocks;
}

/** The permanent installation starts with the filmed streets and a continuous
 *  walk. Optional cache space supports more starting points across the survey. */
export function* prioritize(dir: string, possible: Set<string>, cache: StreetCache, points?: Point[],
    budget = cache.limit, permanent = true): Generator<string> {
  const { lengths, segments, net, fronts } = coverage(dir);
  if (points) {
    const path = points.length > 1 ? route(net, points) : points;
    if (!path.length) throw new Error("No stops on this road network");
    for (const id of corridor(path,undefined,fronts)) if (possible.has(id)) yield id;
    return;
  }
  const chosen = new Set<string>();
  for (const id of cache.entries.keys()) {
    const b = blockOf(id);
    if (!chosen.has(b) && cellsOf(b).every(k => permanent ? cache.entries.get(k)?.permanent : cache.entries.has(k))) chosen.add(b);
  }
  const starts = new Set<string>();
  if (permanent) {
    for (const id of itinerary(net,fronts).priority) starts.add(id);
  } else {
    for (const id of arrivals(dir,fronts)) starts.add(id);
  }
  for (const id of starts) if (possible.has(id) && !chosen.has(id)) {
    chosen.add(id); yield id;
  }
  // Refit as each district supplies real costs. Blocks in the worker queue
  // count towards the estimate even though their files have not arrived.
  const features = costInputs(dir, lengths);
  while (chosen.size < possible.size) {
    const { actual, estimates } = costs(features, cache);
    const prices = new Map([...estimates, ...actual]);
    let room = budget / 1e6;
    for (const id of chosen) room -= prices.get(id) ?? 0;
    const wanted = room > 0 ? select(requirements(segments, possible, chosen, fronts), prices, lengths, room) : new Set<string>();
    // The final few blocks may be smaller than the estimate for the queue.
    // Grow the remaining perimeter until the writer reaches its byte limit.
    const candidates = wanted.size ? new Set([...chosen, ...wanted]) : possible;
    let added = 0;
    for (const id of expand(candidates, chosen, lengths, segments, prices, k => actual.get(k), true)) {
      yield id;
      if (++added === 128 && wanted.size) break;
    }
    if (!added || !wanted.size) return;
  }
}

/** One write per cell, after the whole block fits. An interrupted run resumes
 *  from any completed files. A running player never evicts a warmed street. */
export async function warm(dir: string, cache: StreetCache, order: Iterable<string>, threads: number, budget: number, log: Progress = console.log, mode: "seed" | "free" | "route" = "seed",
    create: (dir: string, threads: number) => Pool = (d, n) => new Generators(d, n)): Promise<Ready> {
  const began = performance.now(), permanent = mode === "seed";
  const state: Ready = { blocks: 0, cells: 0, bytes: 0, skipped: 0 };
  if (!Number.isInteger(threads) || threads < 1 || threads > 32 || !Number.isSafeInteger(budget) || budget < 0 || budget > cache.limit) throw new Error("Invalid warm budget or concurrency");
  const path = mode === "route" ? [...new Set(order)] : undefined;
  const pinned = path ? cache.pinRoute(path) : 0, next = (path ?? order)[Symbol.iterator]();
  let pool: Pool | undefined, end = false, misses = 0;
  // A short ordered window keeps workers busy if one shopping street takes
  // longer than the blocks beside it. Commit in route order even after a restart.
  // Limit retained results, including those behind a slow first block.
  const ahead = Math.min(16, Math.max(3, 2 * threads));
  type Batch = { id: string; keys: string[]; missing: number };
  const window: Batch[] = [], seen = new Set<string>();
  const queue: { batch: Batch; id: string }[] = [], done = new Map<string, Generated>();
  const running = new Set<Promise<void>>();
  let failure: unknown;
  try {
    const allocated = () => permanent ? cache.seed : path ? pinned + state.bytes : cache.used;
    while (allocated() < budget && misses < 8) {
      while (window.length < ahead && !end) {
        const step = next.next();
        if (step.done) { end = true; break; }
        const id = step.value;
        if (seen.has(id)) continue;
        seen.add(id);
        const keys = cellsOf(id);
        if (keys.every(k => permanent ? cache.entries.get(k)?.permanent : cache.entries.has(k))) continue;
        const batch: Batch = { id, keys, missing: 0 };
        for (const k of keys) if (!cache.entries.has(k)) {
          queue.push({ id: k, batch }); batch.missing++;
        }
        window.push(batch);
      }
      if (!window.length) break;
      if (failure) throw failure;
      while (queue.length && running.size < threads) {
        const { id, batch } = queue.shift()!;
        pool ??= create(dir, threads);
        const job: Promise<void> = pool.build(...split(id)).then(result => {
          if (result.error) throw new Error(`${id} ${result.error}`);
          done.set(id, result); batch.missing--;
        }).catch(e => { failure ??= e; }).finally(() => { running.delete(job); });
        running.add(job);
      }
      if (window[0].missing) {
        await Promise.race(running);
        continue;
      }
      const { id, keys } = window.shift()!;
      let add = 0, promote = 0;
      for (const k of keys) {
        const e = cache.entries.get(k);
        if (permanent && e && !e.permanent) { await cache.header(k); promote += e.size; }
        if (!e) add += done.get(k)?.bytes?.length ?? Infinity;
      }
      if (allocated() + add + promote > budget || !cache.room(add, new Set([id, ...window.map(item => item.id)]))) {
        state.skipped++;
        if (Number.isFinite(add)) misses++;
        log(`${id} skipped (${Number.isFinite(add) ? "storage limit" : "empty cell"})`);
      } else {
        misses = 0;
        for (const k of keys) {
          const bytes = done.get(k)?.bytes;
          if (bytes) {
            if (!cache.put(k, bytes, permanent)) throw new Error("Street storage changed while warming");
            state.cells++;
          } else if (permanent) cache.keep(k);
        }
        state.blocks++; state.bytes += add + promote;
        log(`${id} ready, ${Math.round((add + promote) / 1e3)} kB, ${permanent ? "seed" : path ? "seed + route" : "total"} ${(allocated() / GB).toFixed(3)} GB, ${state.cells} cells in ${Math.round((performance.now()-began)/1000)} s, RSS ${Math.round(process.memoryUsage().rss / 1e6)} MB`);
      }
      for (const k of keys) done.delete(k);
    }
  } finally {
    await pool?.close();
    await Promise.all(running);
    next.return?.();
    if (path) { cache.saveVisits(); cache.pinned.clear(); }
  }
  return state;
}
