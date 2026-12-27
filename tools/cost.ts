// node tools/cost.ts x z [x z …]: triangles of the walls and the parts of cells, with and without the finishes (BARE=1); WHO=1: by the function that made them.
import { readFileSync, readdirSync } from "node:fs"; import { deserialize } from "node:v8";
import { Builder } from "../bake/city/build.ts"; import { compose, parts } from "../bake/city/cell-worker.ts"; import { City } from "../bake/city/data.ts";
const city = new City(process.env.TILES ?? "data/city/tiles/centre", deserialize(readFileSync(`cache/${readdirSync("cache").find(n => n.startsWith("city-"))!}`))), kit = await parts(process.env.DIR ?? "bench"), a = process.argv.slice(2).map(Number); let own = 0, placed = 0;
for (let i = 0; i < a.length; i += 2) { const b = new Builder(a[i] * 64, a[i + 1] * 64); compose(b, city, a[i], a[i + 1], kit.far); own += b.idx.length / 3; placed += b.placed.length; }
if (process.env.WHO) {
  // Who made them: every fiftieth call of what draws is asked where it came from.
  const who = new Map<string, number>(), P = Builder.prototype as any; let n = 0; for (const k of ["quad", "sweep", "slab", "bar", "beam", "tri", "plate", "face"]) { const old = P[k]; let deep = false; P[k] = function (...v: any[]) { if (deep || P.deep || n++ % 50) { return old.apply(this, v); } P.deep = true; const t = this.idx.length, at = new Error().stack!.split("\n").slice(2).find(l => !/build\.ts|cost\.ts/.test(l)) ?? "", m = /at (?:async )?(\S+) .*\/(\w+)\.ts/.exec(at), key = m ? `${m[2]}.${m[1]}` : "?"; try { return old.apply(this, v); } finally { P.deep = false; who.set(key, (who.get(key) ?? 0) + (this.idx.length - t) / 3 * 50); } }; }
  for (let i = 0; i < a.length; i += 2) { const b = new Builder(a[i] * 64, a[i + 1] * 64); compose(b, city, a[i], a[i + 1], kit.far); } console.log([...who].sort((p, q) => q[1] - p[1]).slice(0, 24).map(([k, v]) => `${k} ${(v / a.length * 2 / 1000).toFixed(1)}k`).join(", "));
}
console.log(process.env.BARE ? "without" : "with", "finishes: per cell", Math.round(own / a.length * 2), "triangles,", Math.round(placed / a.length * 2), "parts");
