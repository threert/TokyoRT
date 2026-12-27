// node tools/rays.ts x z [x z …]: what the triangles are that rays meet in cells: the walls at several tolerances, and the parts that cost most.
import { readFileSync, readdirSync } from "node:fs"; import { deserialize } from "node:v8";
import { Builder } from "../bake/city/build.ts"; import { compose, parts, thin } from "../bake/city/cell-worker.ts"; import { City } from "../bake/city/data.ts"; import { met, ready, reduced } from "../bake/city/far.ts";
await ready; const city = new City(process.env.TILES ?? "data/city/tiles/centre", deserialize(readFileSync(`cache/${readdirSync("cache").find(n => n.startsWith("city-"))!}`))), kit = await parts(process.env.DIR ?? "bench"), a = process.argv.slice(2).map(Number), all = new Map<string, [number, number]>();
for (let i = 0; i < a.length; i += 2) {
  const b = new Builder(a[i] * 64, a[i + 1] * 64); compose(b, city, a[i], a[i + 1], kit.far); const own = b.mesh(), t = performance.now(), n = (l: any[]) => `${(l.reduce((a, m) => a + m.index.length, 0) / 3e3).toFixed(0)}k`, at = [`a centimetre ${n([reduced(own, 0.012)])}`, `as they are met ${n(met(own))}`]; let sum = 0;
  for (const p of b.placed) { const m = kit.ray.get(p.piece); if (!m || thin.has(p.piece) || p.piece.startsWith("leaf.weed")) continue; const n = m.index.length / 3, e = all.get(p.piece) ?? [0, n]; e[0]++; sum += n; all.set(p.piece, e); }
  console.log(`${a[i]},${a[i + 1]} walls ${(own.index.length / 3e3).toFixed(0)}k -> ${at.join(" ")} (${((performance.now() - t) / 1000).toFixed(1)} s), ${b.placed.length} parts ${(sum / 1e3).toFixed(0)}k`);
}
const rows = [...all].map(([k, [n, t]]) => [k, n, t, n * t] as const).sort((p, q) => q[3] - p[3]), total = rows.reduce((s, r) => s + r[3], 0); console.log(`parts ${(total / 1e3).toFixed(0)}k`); console.log(rows.slice(0, 60).map(r => `${r[0]} ${r[1]}×${r[2]}=${(r[3] / 1e3).toFixed(1)}k`).join(", "));
