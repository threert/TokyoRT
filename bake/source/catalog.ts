// node bake/source/catalog.ts <dir> rowFrom rowTo colFrom colTo: what PLATEAU has of each square of about a kilometre.
// Rows count north and columns east inside the first-level mesh 5339, thirty seconds and forty-five seconds each.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const [dir, r0, r1, c0, c1] = process.argv.slice(2), API = "https://api.plateau.reearth.io/datacatalog/citygml/m:";
export const code = (r: number, c: number) => `5339${Math.floor(r / 10)}${Math.floor(c / 10)}${r % 10}${c % 10}`;
mkdirSync(dir, { recursive: true });
const todo: [number, number][] = []; for (let r = +r0; r <= +r1; r++) for (let c = +c0; c <= +c1; c++) todo.push([r, c]);
const rows = new Map<string, { size: Record<string, number>; lod2: number; n: number }>();
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let j; (j = todo.shift());) {
    const m = code(...j), file = join(dir, `catalog_${m}.json`); let text = existsSync(file) ? readFileSync(file, "utf8") : "";
    for (let i = 0; !text && i < 4; i++) try { const q = await fetch(API + m, { signal: AbortSignal.timeout(30000) }); if (q.ok) text = await q.text(); else if (q.status === 404) text = '{"cities":[]}'; } catch { await new Promise(f => setTimeout(f, 1000 * (i + 1))); }
    if (!text) { console.log(`${m} failed`); continue; } writeFileSync(file, text);
    const e = { size: {} as Record<string, number>, lod2: 0, n: 0 }, seen = new Set<string>();
    for (const c of JSON.parse(text).cities ?? []) for (const t of ["bldg", "tran", "brid", "frn", "veg"]) for (const f of c.files?.[t] ?? []) if (f.code === m && !seen.has(f.url)) { seen.add(f.url); e.size[t] = (e.size[t] ?? 0) + f.fileSize; if (t === "bldg") { e.lod2 += f.lod2; e.n += f.features; } }
    rows.set(j.join(), e);
  }
}));
let sum: Record<string, number> = {}; for (let r = +r1; r >= +r0; r--) { let l = `${r} `; for (let c = +c0; c <= +c1; c++) { const e = rows.get(`${r},${c}`); for (const [t, s] of Object.entries(e?.size ?? {})) sum[t] = (sum[t] ?? 0) + s; l += `${((e?.size.bldg ?? 0) / 1e6).toFixed(0).padStart(4)}${e && e.n ? (e.lod2 / e.n > 0.5 ? "+" : "-") : " "}`; } console.log(l); }
console.log("   " + Array.from({ length: +c1 - +c0 + 1 }, (_, i) => String(+c0 + i).padStart(5)).join("")); console.log(Object.entries(sum).map(([t, s]) => `${t} ${(s / 1e9).toFixed(1)} GB`).join("  "));
