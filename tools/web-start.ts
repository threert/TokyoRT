// node tools/web-start.ts <city> <out> <reads.json>: what a visit reads first, in one stream: <out>/start.z and start.json.
// reads.json is `READS` of a page that began with `globalThis.READS = []`, over a slow line, taken when its picture was there:
// [name, offset, bytes] of each read, in order. Reads that touch become one.
import { closeSync, openSync, readFileSync, readSync, writeFileSync } from "node:fs"; import { join } from "node:path"; import { brotliCompressSync, constants, createDeflateRaw } from "node:zlib";
const [city, out, file] = process.argv.slice(2); if (!file) throw new Error("node tools/web-start.ts <city> <out> <reads.json>");
const reads = JSON.parse(readFileSync(file, "utf8")) as [string, number, number][], by = new Map<string, { at: number; end: number; order: number }[]>();
reads.forEach(([name, at, n], order) => { let l = by.get(name); if (!l) by.set(name, l = []); l.push({ at, end: at + n, order }); });
const parts = [...by].flatMap(([name, l]) => { l.sort((a, b) => a.at - b.at); const m: typeof l = []; for (const r of l) { const p = m.at(-1); if (p && r.at <= p.end) { p.end = Math.max(p.end, r.end); p.order = Math.min(p.order, r.order); } else m.push({ ...r }); } return m.map(r => ({ name, ...r })); }).sort((a, b) => a.order - b.order);
const z = createDeflateRaw({ level: 9 }), chunks: Buffer[] = []; z.on("data", c => chunks.push(c)); const done = new Promise(d => z.on("end", d)); let bytes = 0;
for (const { name, at, end } of parts) { const f = openSync(join(name === "movers" ? out : city, `${name}.bin`), "r"), b = Buffer.alloc(end - at); if (readSync(f, b, 0, b.length, at) !== b.length) throw new Error(`${name} ends before ${end}`); closeSync(f); bytes += b.length; if (!z.write(b)) await new Promise(d => z.once("drain", d)); }
z.end(); await done; const all = Buffer.concat(chunks); writeFileSync(join(out, "start.z"), all);
const list = Buffer.from(JSON.stringify({ stored: all.length, parts: parts.map(p => [p.name, p.at, p.end - p.at]) })), small = brotliCompressSync(list, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } }); writeFileSync(join(out, "start.json"), small);
console.log(`${reads.length} reads, ${parts.length} parts of ${(bytes / 1e6).toFixed(1)} MB → start.z ${(all.length / 1e6).toFixed(1)} MB, start.json ${(small.length / 1e3).toFixed(0)} kB`);
