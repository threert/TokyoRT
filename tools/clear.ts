// node tools/clear.ts <clip.json> [metres]: what a clip's camera comes closer to than so many metres: each place, how close, and what it is.
// The clip is what `tools/route.mjs <name> clip` prints. Only the way below the roofs is looked at.
import { readFileSync } from "node:fs";
import { Builder, placedMesh } from "../bake/city/build.ts";
import { compose, parts } from "../bake/city/cell-worker.ts";
import { CELL, City } from "../bake/city/data.ts";
const [file, near = "0.9"] = process.argv.slice(2), R = +near, { clip } = JSON.parse(readFileSync(file, "utf8")), tiles = process.env.TILES ?? "data/city/tiles/centre", city = new City(tiles); city.number(); city.rasterize(1);
const keys: number[][] = clip.keys, spots: number[][] = [], spline = (s: number, d: number) => { const i = Math.min(keys.length - 2, Math.floor(s)), f = s - i, b = keys[i][d], c = keys[i + 1][d], a = keys[i - 1]?.[d] ?? 2 * b - c, e = keys[i + 2]?.[d] ?? 2 * c - b; return 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - e) * f * f + (3 * b - a - 3 * c + e) * f * f * f); };
for (let s = 0; s < keys.length - 1; s += 0.02) { const x = spline(s, 0), z = spline(s, 1), up = spline(s, 2); if (up > 30) break; spots.push([x, city.ground(x, z) + up, z, s]); }
const kit = await parts(process.env.DIR ?? "bench"), G = 1, grid = new Map<string, number[]>(); spots.forEach(([x, , z], i) => { for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) { const k = `${Math.floor(x / G) + a},${Math.floor(z / G) + c}`, l = grid.get(k); if (l) l.push(i); else grid.set(k, [i]); } });
const best = new Map<string, { d: number; at: number[] }>(), touch = (P: ArrayLike<number>, idx: ArrayLike<number> | null, ox: number, oz: number, what: string) => {
  // Corners, and the middles of edges of what has large faces.
  const try1 = (x: number, y: number, z: number) => { const l = grid.get(`${Math.floor(x / G)},${Math.floor(z / G)}`); if (l) for (const i of l) { const [X, Y, Z] = spots[i], d = Math.hypot(X - x, Y - y, Z - z); if (d < R && d < (best.get(what)?.d ?? Infinity)) best.set(what, { d, at: spots[i] }); } };
  if (!idx) { for (let i = 0; i < P.length; i += 3) try1(P[i] + ox, P[i + 1], P[i + 2] + oz); return; }
  for (let t = 0; t < idx.length; t += 3) { const v = [0, 1, 2].map(k => [P[idx[t + k] * 3] + ox, P[idx[t + k] * 3 + 1], P[idx[t + k] * 3 + 2] + oz]); for (let k = 0; k < 3; k++) { const a = v[k], c = v[(k + 1) % 3], n = Math.min(60, Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]) / 0.5))); for (let s = 0; s < n; s++) try1(a[0] + (c[0] - a[0]) * s / n, a[1] + (c[1] - a[1]) * s / n, a[2] + (c[2] - a[2]) * s / n); } }
};
const cells = new Set(spots.flatMap(([x, , z]) => [-2, 2].flatMap(a => [-2, 2].map(c => `${Math.floor((x + a) / CELL)},${Math.floor((z + c) / CELL)}`))));
for (const k of cells) { const [x, z] = k.split(",").map(Number), b = new Builder(x * CELL, z * CELL); compose(b, city, x, z, kit.far); touch(b.pos, b.idx, b.ox, b.oz, `walls and ground of ${k}`); for (const p of b.placed) { if (!spots.some(s => Math.hypot(s[0] - p.x - b.ox, s[2] - p.z - b.oz) < 14)) continue; const m = placedMesh(kit.far.get(p.piece)!, p); touch(m.position, m.index, b.ox, b.oz, `${p.piece} at ${(p.x + b.ox).toFixed(1)},${(p.z + b.oz).toFixed(1)}`); } }
console.log(`${spots.length} places in ${cells.size} cells`); for (const [what, { d, at }] of [...best].sort((a, b) => a[1].at[3] - b[1].at[3])) console.log(`${d.toFixed(2)} m at ${at[0].toFixed(1)},${at[2].toFixed(1)} (key ${at[3].toFixed(1)}): ${what}`);
