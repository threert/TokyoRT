// PLANS=1 [LIST=20] [CAMS=file.json] [EACH=2] [BY=plan|roof] node tools/plans.ts <x0> <z0> <x1> <z1>: how the buildings between
// two corners are put together and what stands on them, counted, without baking anything. CAMS writes cameras that look at one
// of each sort, for `CAMS=file.json node tools/bench.mjs <label> <name…>`.
import { deserialize } from "node:v8";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { Builder } from "../bake/city/build.ts";
import { building, PLANS } from "../bake/city/building.ts";
import { City } from "../bake/city/data.ts";

const env = process.env, tiles = env.TILES ?? "data/city/tiles/centre", city = new City(tiles, deserialize(readFileSync(`cache/${readdirSync("cache").find(n => n.startsWith("city-"))!}`))), [x0, z0, x1, z1] = process.argv.slice(2).map(Number);
let b = new Builder(x0, z0), n = 0, triangles = 0; if (!env.PLANS) throw new Error("PLANS=1, please");
for (const t of city.around(x0, z0, x1, z1)) for (const q of t.buildings) if (q.x >= x0 && q.x < x1 && q.z >= z0 && q.z < z1) { if (n++ % 12 === 0) { triangles += b.idx.length / 3; b = new Builder(x0, z0); } building(b, city, q); }
console.log(`${n} buildings, ${triangles + b.idx.length / 3 | 0} triangles`);
for (const by of ["plan", "roof"] as const) { const sum = new Map<string, number>(); for (const p of PLANS) { const k = `${p.kind} ${p[by] || "-"}${by === "plan" && p.was !== p.plan ? ` (was ${p.was})` : ""}`; sum.set(k, (sum.get(k) ?? 0) + 1); } console.log(`by ${by}: ${[...sum].sort().map(([k, v]) => `${k} ${v}`).join(", ")}`); }
console.log(PLANS.filter(p => p.kind !== "house").slice(0, +(env.LIST ?? 0)).map(p => `${p.x.toFixed(0)},${p.z.toFixed(0)} h${p.h.toFixed(0)} ${p.kind} ${p.order} ${p.plan} ${p.roof} ${p.suit} wall ${p.wall.map(v => Math.round(v))}`).join("\n"));
if (env.CAMS) {
  const roof = env.BY === "roof", used = new Map<string, number>(), cameras: Record<string, unknown> = {}, r = (v: number) => +v.toFixed(1);
  for (const p of PLANS.filter(p => p.front && p.h > 9 && p.h < 48 && p.front.w > 6 && p.front.w < 26 && p.front.street > 0.6).sort((a, c) => a.x * 7.13 % 1 - c.x * 7.13 % 1)) {
    const k = roof ? p.roof : p.plan + (p.stair ? "+stair" : ""), have = used.get(k) ?? 0; if (!k || have >= +(env.EACH ?? 2)) continue;
    const f = p.front!, u = f.w / 2, most = roof ? 34 : 26; let d = 1; while (d < most && !city.buildingAt(f.x + f.tx * u + f.nx * (d + 1), f.z + f.tz * u + f.nz * (d + 1))) d += 0.5; if (d < 9) continue;
    // Fronts from half their height; roofs from the other side of the street, a little over them.
    const D = Math.min(d, roof ? 30 : 17), H = roof && p.roof !== "repair" ? p.h + 5 : Math.min(p.h * 0.45, 9), free = (s: number) => [0.6, 1].every(t => !city.buildingAt(f.x + f.tx * (u + s * t) + f.nx * D * t, f.z + f.tz * (u + s * t) + f.nz * D * t)), side = [1, -1, 0.5, -0.5, 0].map(k => D * (roof ? 0.45 : 0.28) * k).find(free); if (side === undefined) continue; used.set(k, have + 1);
    cameras[`${k}${have + 1}`] = { eye: [r(f.x + f.tx * (u + side) + f.nx * D), r(f.z + f.tz * (u + side) + f.nz * D), r(H)], look: [r(f.x + f.tx * u), r(f.z + f.tz * u), r(roof ? p.roof === "repair" ? p.h * 0.55 : p.h + 1 : H + 1)], fov: roof ? 58 : 68, note: `${p.kind} ${p.order} ${p.h.toFixed(0)} m` };
  }
  writeFileSync(env.CAMS, JSON.stringify({ light: { hour: 13, cover: 0.18, mist: 0.12, move: { cars: 0, people: 60 } }, cameras }, null, 1)); console.log(Object.keys(cameras).join(" "));
}
