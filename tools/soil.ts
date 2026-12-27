// node tools/soil.ts x z [x z …]: what the marks where things stand cost a cell: triangles and milliseconds, and whether they opened a seam.
import { readFileSync, readdirSync } from "node:fs"; import { deserialize } from "node:v8";
import { Builder } from "../bake/city/build.ts"; import { compose, parts } from "../bake/city/cell-worker.ts"; import { City } from "../bake/city/data.ts"; import { soil } from "../bake/city/soil.ts";
const city = new City(process.env.TILES ?? "data/city/tiles/centre", deserialize(readFileSync(`cache/${readdirSync("cache").find(n => n.startsWith("city-"))!}`))), kit = await parts(process.env.DIR ?? "bench"), a = process.argv.slice(2).map(Number);
/** Edges, by where they are, that a triangle has on one side only. */
const open = (b: Builder) => { const m = new Map<string, number>(), k = (v: number) => [0, 1, 2].map(i => Math.round(b.pos[v * 3 + i] * 2000)).join(); for (let t = 0; t < b.idx.length; t += 3) for (let e = 0; e < 3; e++) { const p = k(b.idx[t + e]), q = k(b.idx[t + (e + 1) % 3]); if (p === q) continue; const key = p < q ? `${p}|${q}` : `${q}|${p}`; m.set(key, (m.get(key) ?? 0) + (p < q ? 1 : -1)); } let n = 0; for (const v of m.values()) if (v) n++; return n; };
/** Area of all triangles: it stays what it was. */
const area = (b: Builder) => { let s = 0; const P = b.pos; for (let t = 0; t < b.idx.length; t += 3) { const [i, j, k] = [0, 1, 2].map(e => b.idx[t + e] * 3), u = [0, 1, 2].map(e => P[j + e] - P[i + e]), v = [0, 1, 2].map(e => P[k + e] - P[i + e]); s += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2; } return s; };
for (let i = 0; i < a.length; i += 2) {
  const b = new Builder(a[i] * 64, a[i + 1] * 64); (globalThis as any).noSoil = true; const t0 = performance.now(); compose(b, city, a[i], a[i + 1], kit.far); const t1 = performance.now(), n = b.idx.length / 3, s = area(b), o = open(b), t2 = performance.now(); (globalThis as any).noSoil = false; soil(b, city, kit.far); const t3 = performance.now();
  console.log(`${a[i]},${a[i + 1]}: ${n} triangles in ${(t1 - t0).toFixed(0)} ms; marks +${b.idx.length / 3 - n} in ${(t3 - t2).toFixed(0)} ms; area ${s.toFixed(1)} ${area(b).toFixed(1)}; open edges ${o} ${open(b)}`);
}
