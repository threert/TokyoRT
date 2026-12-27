// node bake/source/fetch.ts <raw dir> <catalogue dir> rowFrom rowTo colFrom colTo [types] [dir with files we have …]: CityGML of these squares.
import { existsSync, linkSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, createWriteStream } from "node:fs";
import { Readable } from "node:stream"; import { pipeline } from "node:stream/promises"; import { join } from "node:path";
const [raw, cat, r0, r1, c0, c1, types = "bldg,tran,brid,frn,veg", ...have] = process.argv.slice(2), dir = join(raw, "plateau"); mkdirSync(dir, { recursive: true });
const code = (r: number, c: number) => `5339${Math.floor(r / 10)}${Math.floor(c / 10)}${r % 10}${c % 10}`, jobs: { url: string; file: string; size: number }[] = [], old = have.map(d => [d, readdirSync(d).filter(f => f.endsWith(".gml"))] as const); let linked = 0;
for (let r = +r0; r <= +r1; r++) for (let c = +c0; c <= +c1; c++) { const m = code(r, c), q = JSON.parse(readFileSync(join(cat, `catalog_${m}.json`), "utf8"));
  for (const t of types.split(",")) {
    const from = old.find(([, l]) => l.some(f => f.startsWith(`${m}_${t}`))); if (from) { for (const f of from[1]) if (f.startsWith(`${m}_${t}`) && !existsSync(join(dir, f))) { linkSync(join(from[0], f), join(dir, f)); linked++; } continue; }
    const urls = new Map<string, number>(); for (const w of q.cities ?? []) for (const f of w.files?.[t] ?? []) if (f.code === m) urls.set(f.url, f.fileSize ?? 0);
    [...urls].forEach(([url, size], i) => { const file = join(dir, `${m}_${t}${i ? `_${i}` : ""}.gml`); if (!existsSync(file)) jobs.push({ url, file, size }); });
  } }
let done = 0, bytes = 0; const all = jobs.reduce((a, j) => a + j.size, 0), t0 = performance.now(), n = jobs.length; console.log(`${linked} linked, ${n} to download, ${(all / 1e9).toFixed(1)} GB`); jobs.sort((a, b) => b.size - a.size);
await Promise.all(Array.from({ length: 4 }, async () => { for (let j; (j = jobs.shift());) { for (let i = 0; ; i++) try { const q = await fetch(j.url, { signal: AbortSignal.timeout(900000) }); if (!q.ok) throw new Error(String(q.status)); await pipeline(Readable.fromWeb(q.body as any), createWriteStream(j.file + ".part")); renameSync(j.file + ".part", j.file); break; } catch (e) { if (i > 4) { console.log(`failed ${j.file} ${(e as Error).message}`); break; } await new Promise(f => setTimeout(f, 3000 * (i + 1))); }
  if (existsSync(j.file)) bytes += statSync(j.file).size; if (++done % 10 === 0 || done === n) console.log(`${done} of ${n}, ${(bytes / 1e9).toFixed(2)} GB, ${(bytes / 1e6 / ((performance.now() - t0) / 1000)).toFixed(1)} MB/s`); } }));
console.log("done");
