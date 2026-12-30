// Only the native player started with this process knows the loopback URL.
// All externally supplied keys must be in the block index of this installation.
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { blocks, fixedBytes } from "./package.ts";
import type { Focus } from "../../src/street-format.ts";
import { StreetCache, blockOf, cellsOf, key, split } from "./cache.ts";
import { Generators } from "./generate.ts";
import { checkRules, installation } from "./install.ts";
import { Readers } from "./unpack.ts";
import { baseFiles, packs, ranges } from "./ranges.ts";

export async function serve(dir: string, threads = 3, log: (s: string) => void = console.log, detail = dir) {
  const config = installation(dir), possible = blocks(dir);
  if (!Number.isInteger(threads) || threads < 0 || threads > 32) throw new RangeError("Invalid generator count");
  if (threads) checkRules(config);
  if (possible.size !== config.blocks || fixedBytes(dir) > config.fixed) throw new Error("Changed street installation");
  // An isolated benchmark uses the same base and generator with its own cell directory.
  const cache = new StreetCache(detail, config.source, config.limit - config.fixed, dir);
  if (cache.seed + config.reserve > cache.limit) throw new Error("Not enough space reserved for runtime generation");
  const readers = new Readers(dir);
  const base = new Map<string, Awaited<ReturnType<typeof ranges>>>();
  const closeBase = () => Promise.all([...base.values()].map(file => file.close()));
  try {
    for (const name of baseFiles(dir)) base.set(name, await ranges(dir, name, readers.read));
  } catch (e) { await closeBase(); throw e; }
  const prefix = "/" + randomBytes(18).toString("hex") + "/";
  const busy = new Set<string>(), failed = new Map<string, number>(), empty = new Set<string>();
  let workers: Generators | undefined, opening: Promise<void> | undefined, todo: string[] = [], closed = false;
  let idle: NodeJS.Timeout | undefined, generated = 0;
  function releaseWhenIdle() {
    if (closed || busy.size || !workers) return;
    clearTimeout(idle);
    idle = setTimeout(() => {
      if (closed || busy.size || !workers) return;
      const old = workers;
      workers = undefined; opening = undefined;
      void old.close().catch(e => log("Cannot retire generators " + String(e)));
    }, 75_000);
    idle.unref();
  }
  function pump() {
    if (closed || !threads || !todo.length || (failed.get("survey") ?? 0) > Date.now()) return;
    if (!workers) {
      opening ??= Generators.open(dir, threads).then(w => {
        workers = w; failed.delete("survey"); pump(); releaseWhenIdle();
      }).catch(e => {
        log("Cannot open street survey: " + String(e));
        failed.set("survey", Date.now() + 30000);
        opening = undefined;
      });
      return;
    }
    while (!closed && todo.length && workers.free) {
      const id = todo.shift()!;
      if (cache.entries.has(id) || busy.has(id) || (failed.get(id) ?? 0) > Date.now() || empty.has(blockOf(id))) continue;
      busy.add(id);
      const began = performance.now();
      void workers.build(...split(id)).then(r => {
        if (closed) return;
        if (r.error) throw new Error(r.error);
        if (!r.bytes) { empty.add(blockOf(id)); return; }
        if (!cache.put(id, r.bytes, false)) throw new Error("The active streets do not fit the disk limit");
        generated++; failed.delete(id);
        log(`street ${id} ${Math.round(performance.now() - began)} ms, ${r.bytes.length} bytes, ${r.triangles} triangles, ${r.rays} for rays`);
      }).catch(e => {
        if (closed) return;
        failed.set(id, Date.now() + 30000);
        log(`Cannot build ${id} (${e})`);
      }).finally(() => { busy.delete(id); pump(); releaseWhenIdle(); });
    }
  }
  // Requested first, then streets already loaded that must not be evicted.
  async function focus(path: string[]): Promise<Focus> {
    if (path.length !== 3) throw new RangeError("Bad focus");
    const parse = (s: string) => s ? s.split(",").filter(k => possible.has(k)) : [];
    const [generate, want, pinned] = path.map(parse);
    if (generate.length > 32 || want.length + pinned.length > 256) throw new RangeError("Oversized focus");
    cache.touch([...generate, ...want, ...pinned]);
    todo = generate.flatMap(cellsOf).filter(k => !cache.entries.has(k) && !busy.has(k));
    const ready = await Promise.all(want.filter(b => cache.complete(b)).slice(0, 6).map(id => cache.block(id)));
    const pending = generate.filter(b => !cache.complete(b) && !empty.has(b)).length;
    if (todo.length) setImmediate(pump);
    else if (!idle) releaseWhenIdle();
    return { ready, pending, busy: busy.size, generated, errors: failed.size, disk: config.fixed + cache.used, limit: config.limit };
  }
  const server = createServer(async (req, res) => {
    const url = req.url ?? "";
    if (req.method !== "GET" || !url.startsWith(prefix) || url.length > 8192 || closed) {
      res.writeHead(404).end(); return;
    }
    try {
      const [op, ...args] = url.slice(prefix.length).split("/");
      res.setHeader("Cache-Control", "no-store");
      if (op === "focus") {
        const r = await focus(args);
        res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify(r));
        return;
      }
      const [id, start, length] = args;
      if (args.length !== 3 || !/^\d+$/.test(start) || !/^\d+$/.test(length)) throw new RangeError("Bad range");
      let result: Uint8Array;
      if (op === "base" && base.has(id)) result = await base.get(id)!.read(+start, +length);
      else if (op === "cell" && possible.has(blockOf(id))) result = await cache.read(id, +start, +length, readers.read);
      else throw new RangeError("Unknown street");
      res.writeHead(200, { "Content-Type": "application/octet-stream", "Content-Length": result.length }).end(result);
    } catch (e) {
      if (!(e instanceof RangeError)) log(String(e));
      res.writeHead(e instanceof RangeError ? 416 : 500).end();
    }
  });
  await new Promise<void>((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("Missing loopback port");
  return {
    initialCells: cache.entries.size,
    /** Include only complete blocks. The player labels this as a launch
     *  snapshot because replaceable cells can leave the disk during a walk. */
    snapshot() {
      const permanent: string[] = [], cached: string[] = [];
      for (const id of cache.recent.keys()) if (possible.has(id) && cache.complete(id)) {
        (cellsOf(id).every(k => cache.entries.get(k)?.permanent) ? permanent : cached).push(id);
      }
      return { permanent, cached, generating: threads > 0 };
    },
    packs: packs.filter(k => base.has(k)),
    url: `http://127.0.0.1:${address.port}${prefix.slice(0, -1)}`,
    // Launch the first four jobs in parallel with the host's shader compilation.
    prime(x: number, z: number) {
      const id = key(Math.floor(x / 128), Math.floor(z / 128));
      if (closed || !threads || !possible.has(id) || cache.complete(id)) return;
      cache.touch([id]);
      todo = cellsOf(id).filter(k => !cache.entries.has(k));
      pump();
    },
    async close() {
      if (closed) return;
      closed = true;
      clearTimeout(idle);
      const stopped = new Promise<void>(r => server.close(() => r()));
      server.closeAllConnections();
      await opening;
      await Promise.all([readers.close(), workers?.close(), closeBase(), stopped]);
      cache.saveVisits();
    },
  };
}
