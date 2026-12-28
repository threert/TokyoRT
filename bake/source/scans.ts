// node bake/source/scans.ts <dir>: the relief scans that bake/textures.ts asks for, two thousand points wide, from Poly Haven. CC0.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const dir = process.argv[2], MAPS = ["diff", "nor_gl", "rough", "ao"], here = import.meta.dirname;
if (!dir) throw new Error("usage: node bake/source/scans.ts <dir>");
/** Cut out of the middle of a larger scan, so that it has no joints: which one, and where (tools/seamless.mjs). */
const CUT: Record<string, { from: string; at: [x: number, y: number, side: number] }> = { granite_slab: { from: "granite_tile_03", at: [0.36, 0.05, 0.29] } };
const names = [...new Set([...readFileSync(join(here, "../textures.ts"), "utf8").matchAll(/photo\(d, "(\w+)"/g)].map(m => m[1]))], jobs: { url: string; file: string }[] = [];
const ask = (name: string, wide: "2k" | "4k", file: (map: string) => string) => { for (const m of MAPS) if (!existsSync(file(m))) jobs.push({ url: `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/${wide}/${name}/${name}_${m}_${wide}.jpg`, file: file(m) }); };
const own = (name: string, m: string) => join(dir, name, `${name}_${m}_2k.jpg`), cuts = names.filter(n => CUT[n] && !MAPS.every(m => existsSync(own(n, m))));
for (const n of names) { mkdirSync(join(dir, n), { recursive: true }); if (!CUT[n]) ask(n, "2k", m => own(n, m)); }
for (const n of cuts) { mkdirSync(join(dir, "large"), { recursive: true }); ask(CUT[n].from, "4k", m => join(dir, "large", `${CUT[n].from}_${m}.jpg`)); }
const all = jobs.length; let failed = 0;
await Promise.all(Array.from({ length: 6 }, async () => { for (let j; (j = jobs.shift());) for (let i = 1; ; i++) try {
  const q = await fetch(j.url, { headers: { "User-Agent": "city-compiler/1.0" }, signal: AbortSignal.timeout(120000) }); if (!q.ok) throw new Error(String(q.status));
  writeFileSync(`${j.file}.part`, Buffer.from(await q.arrayBuffer())); renameSync(`${j.file}.part`, j.file); break;
} catch (e) { if (i === 4) { failed++; console.error(`failed: ${j.url} ${(e as Error).message}`); break; } await new Promise(f => setTimeout(f, 1500 * i)); } }));
if (failed) process.exit(1);
for (const n of cuts) execFileSync(process.execPath, [join(here, "../../tools/seamless.mjs"), join(dir, "large", CUT[n].from), dir, n, ...CUT[n].at.map(String)], { stdio: "inherit" });
console.log(`${names.length} scans, ${all} files fetched`);
