// node tools/check-mesh.ts <tiles dir> x z [x z …]: finds triangles whose winding is against their normals (they would be
// culled, and one could look through the wall) and says which line of the generators made them.
import { Builder } from "../bake/city/build.ts";
import { building } from "../bake/city/building.ts";
import { CELL, City } from "../bake/city/data.ts";
import { ground } from "../bake/city/ground.ts";
import { signs } from "../bake/city/signs.ts";
import { street } from "../bake/city/street.ts";

const [tiles, ...cells] = process.argv.slice(2), city = new City(tiles); city.number(); city.rasterize();
const site: string[] = [], known = new Map<string, string>(), vertex = Builder.prototype.vertex; Error.stackTraceLimit = 9;
Builder.prototype.vertex = function (...a) {
  const s = new Error().stack!; let k = known.get(s);
  if (!k) { const at = s.split("\n").slice(2).map(l => /([\w-]+\.ts):(\d+)/.exec(l)).filter(m => m && m[1] !== "check-mesh.ts"); const out = at.filter(m => m![1] !== "build.ts").slice(0, 2); known.set(s, k = out.map(m => `${m![1]}:${m![2]}`).join(" < ") || at.map(m => m![2]).join()); }
  const i = vertex.apply(this, a); site[i] = k; return i;
};
let bad = 0, all = 0;
for (let c = 0; c + 1 < cells.length; c += 2) {
  const x0 = +cells[c] * CELL, z0 = +cells[c + 1] * CELL, b = new Builder(x0, z0), wrong = new Map<string, [number, number, number]>(); site.length = 0;
  ground(b, city); for (const t of city.around(x0, z0, x0 + CELL, z0 + CELL)) for (const q of t.buildings) if (q.x >= x0 && q.x < x0 + CELL && q.z >= z0 && q.z < z0 + CELL) building(b, city, q);
  signs(b, city); street(b, city);
  const { pos: p, nor: n, idx } = b, seen = new Map<string, [number, number]>();
  for (let i = 0; i < idx.length; i += 3) {
    const [a, d, e] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], u = [0, 1, 2].map(k => p[d + k] - p[a + k]), v = [0, 1, 2].map(k => p[e + k] - p[a + k]), g = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], area = Math.hypot(g[0], g[1], g[2]) / 2;
    if (area < 1e-6) continue; const s = site[idx[i]], dot = [0, 1, 2].reduce((t, k) => t + g[k] * (n[a + k] + n[d + k] + n[e + k]), 0) / (area * 6), w = seen.get(s) ?? [0, 0]; w[0]++; all++;
    if (dot < -0.05 || !Number.isFinite(dot)) { bad++; w[1]++; const o = wrong.get(s); if (!o) wrong.set(s, [p[a] + x0, p[a + 1], p[a + 2] + z0]); } seen.set(s, w);
  }
  for (const [s, [n, w]] of [...seen].filter(v => v[1][1]).sort((a, b) => b[1][1] - a[1][1])) console.log(`${cells[c]},${cells[c + 1]}  ${s}: ${w} of ${n} wrong, first at ${wrong.get(s)!.map(v => v.toFixed(1))}`);
}
console.log(`${bad} of ${all} triangles wound the wrong way`); process.exitCode = bad ? 1 : 0;
