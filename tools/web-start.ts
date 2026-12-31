// node tools/web-start.ts <city> <out> <reads.json>: what a visit reads first, in one stream: <out>/start.z and start.json. The city
// is given by its address, or that of its folder, as tools/web-deflate.ts packed it: https://… or file:///….
// reads.json is `READS` of a page that began with `globalThis.READS = []`, over a slow line, taken when its picture was there:
// [name, offset, bytes] of each read, in order. Reads that touch become one. The stream can be read from the start, or in the pieces
// of some megabytes that `cuts` names, each by itself: [parts, bytes] up to the end
// of each, and its CRC-32.
import { closeSync, openSync, readFileSync, readSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { brotliCompressSync, brotliDecompressSync, constants, crc32, createDeflateRaw, inflateRawSync } from "node:zlib";
import { ranges, type Get } from "../src/packed.ts";
import type { PackIndex } from "@threert/three/virtual";

const [city, out, file, mode] = process.argv.slice(2);
if (!file || (mode && mode !== "--shared")) throw new Error("node tools/web-start.ts <city> <out> <reads.json> [--shared]");
type Read = [string, number, number];
let reads = JSON.parse(readFileSync(file, "utf8")) as Read[];
if (mode === "--shared") {
  // The same kit and traffic geometry load at every street. A desktop
  // trace can also include large multi-step cuts for ray tracing. Omit
  // these and any location-specific cells on a shared mobile launch.
  const root = new URL(city.endsWith("/") ? city : city + "/");
  if (root.protocol !== "file:") throw new Error("Use a local native archive with --shared");
  const list = JSON.parse(readFileSync(new URL("list.json", root), "utf8"));
  const steps = new Set<string>();
  for (const name of ["kit", "movers"]) {
    const path = name + ".json", data = readFileSync(new URL(path, root));
    const pack: PackIndex = JSON.parse((list[path].br ? brotliDecompressSync(data) : data).toString());
    for (const m of pack.meshes) for (const step of m.steps) steps.add(`${name}/${m.offset + step.offset}/${step.bytes}`);
  }
  reads = reads.filter(row => steps.delete(row.join("/")));
  if (!reads.length) throw new Error("No shared parts from this bake in the read trace");
}
const by = new Map<string, { at: number; end: number; order: number }[]>();
reads.forEach(([name, at, n], order) => { let l = by.get(name); if (!l) by.set(name, l = []); l.push({ at, end: at + n, order }); });
const parts = [...by].flatMap(([name, l]) => { l.sort((a, b) => a.at - b.at); const m: typeof l = []; for (const r of l) { const p = m.at(-1); if (p && r.at <= p.end) { p.end = Math.max(p.end, r.end); p.order = Math.min(p.order, r.order); } else m.push({ ...r }); } return m.map(r => ({ name, ...r })); }).sort((a, b) => a.order - b.order);
const z = createDeflateRaw({ level: 9 }), chunks: Buffer[] = []; z.on("data", c => chunks.push(c)); const done = new Promise(d => z.on("end", d)); let bytes = 0, since = 0, stored = 0, sum = 0; const cuts: [number, number, number][] = []; z.on("data", c => { stored += c.length; });
/** Ends a piece: what follows refers to nothing before it. */ const cut = (parts: number) => new Promise<void>(d => z.flush(constants.Z_FULL_FLUSH, () => setImmediate(() => { cuts.push([parts, stored, sum]); since = sum = 0; d(); })));
const get: Get = async (url, from, to, packed) => {
  const plain = packed?.bytes;
  let b: Buffer; if (url.startsWith("file:")) { const f = openSync(new URL(url), "r"); b = Buffer.alloc(to - from); readSync(f, b, 0, b.length, from); closeSync(f); } else { const r = await fetch(url, { headers: { range: `bytes=${from}-${to - 1}` } }); if (r.status !== 206) throw new Error(`${url}: ${r.status}`); b = Buffer.from(await r.arrayBuffer()); }
  if (plain) b = inflateRawSync(b, { finishFlush: constants.Z_SYNC_FLUSH }); if (b.length !== (plain || to - from)) throw new Error(`${url}: ${b.length} bytes, not ${plain || to - from}`); return new Uint8Array(b).buffer;
};
const where = new URL("packed.json", city.endsWith("/") ? city : `${city}/`), { files } = JSON.parse(where.protocol === "file:" ? readFileSync(where, "utf8") : await (await fetch(where)).text()), readers = new Map([...by.keys()].map(n => [n, ranges(files, where.href.slice(0, where.href.lastIndexOf("/")), n, get)]));
/** What comes next is on its way while the last is packed. */ const coming = parts.map(() => undefined as Promise<Uint8Array> | undefined), ask = (i: number) => i < parts.length ? coming[i] ??= Promise.resolve(readers.get(parts[i].name)!(parts[i].at, parts[i].end - parts[i].at)) : undefined;
for (const [i, { name, at, end }] of parts.entries()) { for (let k = 1; k <= 8; k++) void ask(i + k); const b = await ask(i)!; coming[i] = undefined; if (b.length !== end - at) throw new Error(`${name} ends before ${end}`); bytes += b.length; since += b.length; sum = crc32(b, sum); if (!z.write(b)) await new Promise(d => z.once("drain", d)); if (since > 6e6) await cut(i + 1); }
if (since) await cut(parts.length);
z.end(); await done; const all = Buffer.concat(chunks); writeFileSync(join(out, "start.z"), all);
const list = Buffer.from(JSON.stringify({ stored: all.length, cuts, parts: parts.map(p => [p.name, p.at, p.end - p.at]) })), small = brotliCompressSync(list, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }); writeFileSync(join(out, "start.json"), small);
console.log(`${reads.length} reads, ${parts.length} parts of ${(bytes / 1e6).toFixed(1)} MB → start.z ${(all.length / 1e6).toFixed(1)} MB, start.json ${(small.length / 1e3).toFixed(0)} kB`);
