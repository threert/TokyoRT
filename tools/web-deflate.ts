// node tools/web-deflate.ts <city> <out> [--threads 8] name …: the large files of a baked city (near far side afar whole index kit; movers
// comes from <out>, where tools/web-pack.ts puts it) as a site gives them: a third of the size, and still read in parts.
//
// <out>/<name>.z is raw deflate, flushed before every place at which a read may begin: a step of a mesh, a shell, a list.
// From such a place on it can be unpacked without what comes before, so a read is one byte range and one stream. <name>-table.bin
// has the length of each piece, plain and packed, and its CRC-32; packed.json says where every 1024th begins.
import { closeSync, existsSync, fstatSync, openSync, readFileSync, readSync, writeFileSync, writeSync } from "node:fs";
import { join } from "node:path";
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { brotliDecompressSync, constants, crc32, deflateRawSync } from "node:zlib";

export const PAGE = 1024;
type Files = Record<string, { bytes: number; pieces: number; page: number; starts: [plain: number, packed: number][] }>;

if (!isMainThread) {
  // One job: pieces of a file that lie together. Gives back what they became, and how long each is.
  parentPort!.on("message", ({ path, at, lengths }: { path: string; at: number; lengths: Uint32Array }) => {
    const total = lengths.reduce((a, b) => a + b, 0), plain = Buffer.allocUnsafe(total), f = openSync(path, "r"); for (let k = 0; k < total;) { const n = readSync(f, plain, k, total - k, at + k); if (!n) throw new Error(`${path} ends early`); k += n; } closeSync(f);
    const out: Buffer[] = [], sizes = new Uint32Array(lengths.length), sums = new Uint32Array(lengths.length); let k = 0; lengths.forEach((n, i) => { const p = plain.subarray(k, k + n), b = deflateRawSync(p, { level: 6, finishFlush: constants.Z_FULL_FLUSH }); out.push(b); sizes[i] = b.length; sums[i] = crc32(p); k += n; });
    const all = new Uint8Array(Buffer.concat(out)); parentPort!.postMessage({ all, sizes, sums }, [all.buffer as ArrayBuffer, sizes.buffer, sums.buffer]);
  });
} else await main();

async function main() {
  const args = process.argv.slice(2), t = args.indexOf("--threads"), threads = t < 0 ? 8 : +args.splice(t, 2)[1], [city, out, ...names] = args; if (!names.length) throw new Error("node tools/web-deflate.ts <city> <out> [--threads 8] near far side afar whole index kit movers");
  const json = (path: string) => { const b = readFileSync(path); return JSON.parse((b[0] === 0x7b ? b : brotliDecompressSync(b)).toString()); }, world = json(join(city, "world.json"));
  /** Where a read may begin, by file. */
  const cuts: Record<string, Set<number>> = Object.fromEntries(["near", "far", "side", "afar", "whole", "index", "kit", "movers", "towers"].map(n => [n, new Set<number>()]));
  const mesh = (file: string, m?: { offset: number; steps: number[] | { offset: number }[] }) => { if (!m) return; if (typeof m.steps[0] === "number") { const s = m.steps as number[]; for (let i = 5; i < s.length; i += 7) cuts[file].add(m.offset + s[i]); } else for (const s of m.steps as { offset: number }[]) cuts[file].add(m.offset + s.offset); };
  for (const [l, file] of [[world.districts, "whole"], [world.quarters, "afar"]] as const) for (const s of l) { mesh(file, s.mesh); if (s.rays.bytes) cuts[file].add(s.rays.offset); }
  // A full web bake of an enabled city must include the separately
  // addressable tower meshes, even with the traditional list of packs.
  if (world.towers === 1 && names.includes("kit") && !names.includes("towers")) names.push("towers");
  if (names.includes("towers")) for (const m of json(join(city, "towers.json")).meshes) mesh("towers", m);
  const index = openSync(join(city, "index.bin"), "r");
  for (const q of world.quarters) if (q.at) {
    cuts.index.add(q.at[0]); const b = Buffer.alloc(q.at[1]); readSync(index, b, 0, q.at[1], q.at[0]); const list = JSON.parse(b.toString());
    for (const k of list.blocks) { mesh("afar", k.mesh); mesh("afar", k.leaves); if (k.rays.bytes) cuts.afar.add(k.rays.offset); }
    for (const c of list.cells) { mesh("near", c.near); mesh("far", c.far); mesh("far", c.leaves); if (c.shade.bytes) cuts.side.add(c.shade.offset); cuts.side.add(c.side.offset + c.side.placed); for (const s of c.side.shells) if (s.bytes) cuts.side.add(c.side.offset + s.offset); }
  }
  closeSync(index); for (const m of json(join(city, "kit.json")).meshes) mesh("kit", m); if (names.includes("movers")) for (const m of json(join(out, "movers.json")).meshes) mesh("movers", m);

  const at = join(out, "packed.json"), files: Files = existsSync(at) ? JSON.parse(readFileSync(at, "utf8")).files : {}, pool = Array.from({ length: threads }, () => new Worker(import.meta.filename));
  for (const name of names) {
    const t0 = performance.now(), path = join(name === "movers" ? out : city, `${name}.bin`), h = openSync(path, "r"), bytes = fstatSync(h).size; closeSync(h);
    const begins = [...cuts[name].add(0)].filter(c => c < bytes).sort((a, b) => a - b), lengths = begins.map((b, i) => (begins[i + 1] ?? bytes) - b), jobs: { from: number; to: number }[] = [];
    for (let i = 0; i < begins.length;) { let k = i, n = 0; while (k < begins.length && (n === 0 || n + lengths[k] < 24e6)) n += lengths[k++]; jobs.push({ from: i, to: k }); i = k; }
    const o = openSync(join(out, `${name}.z`), "w"), table = new Uint32Array(begins.length * 3), ready = new Map<number, { all: Uint8Array; sizes: Uint32Array; sums: Uint32Array }>(); let next = 0, written = 0, packed = 0; const starts: [number, number][] = [];
    const flush = () => { for (let r; (r = ready.get(written)); written++) { ready.delete(written); const { from } = jobs[written]; r.sizes.forEach((s, i) => { const k = from + i; if (k % PAGE === 0) starts.push([begins[k], packed]); table[k * 3] = lengths[k]; table[k * 3 + 1] = s; table[k * 3 + 2] = r.sums[i]; packed += s; }); for (let k = 0; k < r.all.length;) k += writeSync(o, r.all, k); } };
    await Promise.all(pool.map(async w => { while (next < jobs.length) {
      // What is written first has to be there first: nobody runs far ahead.
      while (next - written > threads * 3) await new Promise(d => setTimeout(d, 5)); if (next >= jobs.length) break; const k = next++, { from, to } = jobs[k];
      ready.set(k, await new Promise((done, fail) => { w.once("message", done); w.once("error", fail); w.postMessage({ path, at: begins[from], lengths: Uint32Array.from(lengths.slice(from, to)) }); })); w.removeAllListeners("error"); flush();
    } }));
    flush(); closeSync(o); writeFileSync(join(out, `${name}-table.bin`), new Uint8Array(table.buffer)); files[name] = { bytes, pieces: begins.length, page: PAGE, starts }; writeFileSync(at, JSON.stringify({ version: 1, files }));
    console.log(`${name}: ${(bytes / 1e6).toFixed(0)} MB in ${begins.length} pieces → ${(packed / 1e6).toFixed(0)} MB (${(packed / bytes * 100).toFixed(1)}%), ${((performance.now() - t0) / 1000).toFixed(0)} s`);
  }
  for (const w of pool) void w.terminate();
}
