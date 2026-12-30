// node bake/net.ts <tiles dir> <out>: where things move: the road network, the terrain, and by the metre where people walk.
import { rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { lines } from "./lines.ts";
import { crossings } from "./city/crossings.ts";
import { City, ISLAND, ROAD, STEP, WALK } from "./city/data.ts";
import { carParks } from "./city/open.ts";
import { compact, terrainData } from "./city/survey.ts";
import { writeArchive } from "./streets/archive.ts";
import { highways } from "./city/highway.ts";
import { pedestrianPaths } from "../src/promenade.ts";

const [tiles, out = "city"] = process.argv.slice(2), city = new City(tiles), firsts = city.number();
const r = city.rasterize(), w = r.w >> 1, h = r.h >> 1;
const { nodes, edges, lit, posts } = crossings(city);
// 1: pavement, 2: a street that is shared with cars, 3: a crossing, 0: elsewhere.
const map = new Uint8Array(w * h), cars = new Uint8Array(w * h), cell = (x: number, z: number) => { const i = Math.floor((x - r.x0) / (STEP * 2)), j = Math.floor((z - r.z0) / (STEP * 2)); return i < 0 || j < 0 || i >= w || j >= h ? -1 : j * w + i; };
for (const e of edges) if (e.wide) for (let i = 0; i + 5 < e.pts.length; i += 3) { const [ax, , az, bx, , bz] = e.pts.slice(i, i + 6), L = Math.hypot(bx - ax, bz - az), half = Math.max(3.2, e.lanes * 1.6) + 1.5; for (let s = 0; s <= L; s += 0.7) for (let o = -half; o <= half; o += 0.7) { const c = cell(ax + (bx - ax) * s / (L || 1) - (bz - az) / (L || 1) * o, az + (bz - az) * s / (L || 1) + (bx - ax) / (L || 1) * o); if (c >= 0) cars[c] = 1; } }
for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const k = j * 2 * r.w + i * 2, g = r.ground[k]; if (r.building[k] || r.building[k + 1] || r.building[k + r.w]) continue; map[j * w + i] = g === WALK ? 1 : g === ROAD && !cars[j * w + i] ? 2 : 0; }
// The expressways, with the height of their decks. Their ends meet each other, and the streets where a ramp comes down.
const motor: { a: number; b: number; one: number; lanes: number; wide: number; speed: number; pts: number[]; up: number }[] = [], ends: number[] = [], street = new Map<string, number[]>(), spot = (x: number, z: number) => `${Math.round(x / 8)},${Math.round(z / 8)}`;
for (const e of edges) for (const i of [e.a, e.b]) { const k = spot(nodes[i][0], nodes[i][2]), l = street.get(k); if (l) l.push(i); else street.set(k, [i]); }
const node = (x: number, y: number, z: number): number => {
  for (const i of ends) if (Math.hypot(nodes[i][0] - x, nodes[i][2] - z) < 2.5 && Math.abs(nodes[i][1] - y) < 2.5) return i;
  if (y - city.ground(x, z) < 1.6) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const k of street.get(`${Math.round(x / 8) + i},${Math.round(z / 8) + j}`) ?? []) if (Math.hypot(nodes[k][0] - x, nodes[k][2] - z) < 3) return k;
  nodes.push([Math.round(x * 100) / 100, Math.round(y * 100) / 100, Math.round(z * 100) / 100]); ends.push(nodes.length - 1); return nodes.length - 1;
};
for (const w of highways(city).ways) { const p = w.posts, f = p[0], t = p[p.length - 1], keep = p.filter((_, i) => i % 2 === 0 || i === p.length - 1); motor.push({ a: node(f.x, f.y, f.z), b: node(t.x, t.y, t.z), one: w.one ? 1 : 0, lanes: w.lanes, wide: 1, speed: w.link ? 40 : 70, pts: keep.flatMap(q => [q.x, q.y, q.z].map(v => Math.round(v * 100) / 100)), up: 1 }); }
const all = city.manifest.tiles.map(t => city.tile(t.x, t.z)!);
// Zebra stripes are many small white areas: a dozen of them close together on a road make a crossing.
const white = new Uint8Array(w * h); for (const t of all) for (const a of t.areas) if (a.kind === 9) for (const p of a.polygons) { const q = p[0], n = q.length / 2; let x = 0, z = 0, area = 0; for (let i = 0; i < n; i++) { const l = (i + 1) % n; x += q[i * 2] / n; z += q[i * 2 + 1] / n; area += q[i * 2] * q[l * 2 + 1] - q[l * 2] * q[i * 2 + 1]; } area = Math.abs(area) / 2; if (area > 0.8 && area < 4) { const c = cell(x, z); if (c >= 0) white[c]++; } }
let zebra = 0; for (let j = 3; j < h - 3; j++) for (let i = 3; i < w - 3; i++) { const c = j * w + i; if (map[c] === 1 || r.building[j * 2 * r.w + i * 2]) continue; let n = 0; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) n += white[c + b * w + a]; let near = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) near += white[c + b * w + a]; if (n >= 5 && near) { map[c] = 3; zebra++; } }
// Nobody walks through poles, trees, rails and fences.
const block = (x: number, z: number) => { const c = cell(x, z); if (c >= 0 && map[c] !== 3) map[c] = 0; };
for (const t of all) { for (const p of t.props) if ([0, 1, 2, 3, 4, 6, 7, 9, 10, 13, 15, 16, 17].includes(p.kind)) block(p.x, p.z); for (let i = 0; i < t.walls.length; i += 5) { const [ax, az, bx, bz] = t.walls.subarray(i, i + 4), n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.6); for (let k = 0; k <= n; k++) block(ax + (bx - ax) * k / Math.max(1, n), az + (bz - az) * k / Math.max(1, n)); } }
for (const p of posts) block(p.x, p.z);
void ISLAND;
// The files may be shared with another city (hard links): they are made anew, not written into.
const write = (name: string, data: Uint8Array | string) => { rmSync(join(out, name), { force: true }); writeFileSync(join(out, name), data); };
// How high whatever stands there is, every two metres, in metres over the ground: for the eye's adaptation and for flying.
const stride = Math.max(4, 2 * Math.ceil(Math.max(r.w, r.h) / 16384)), tw = Math.floor(r.w / stride), th = Math.floor(r.h / stride);
const tops = new Uint8Array(tw * th);
for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) {
  let t = 0;
  for (let b = 0; b < stride; b += 2) for (let a = 0; a < stride; a += 2) t = Math.max(t, r.top[(j * stride + b) * r.w + i * stride + a] / 10);
  const x = r.x0 + (i + 0.5) * STEP * stride, z = r.z0 + (j + 0.5) * STEP * stride;
  tops[j * tw + i] = t ? Math.min(255, Math.max(1, Math.round(t - city.ground(x, z)))) : 0;
}
write("tops.bin", tops);
// The ground that everybody goes on is the one that the streets were laid on, not the survey's: under a railway that is the street, not
// the bank.
const lands = city.terrains, heights = lands.length === 1 ? city.heights : new Float32Array(lands.reduce((sum, t) => sum + t.heights.length, 0));
let offset = 0;
const terrains = lands.length > 1 ? lands.map(({ heights: samples, ...t }) => {
  const from = offset; heights.set(samples, offset); offset += samples.length;
  return { ...t, offset: from };
}) : undefined;
write("walk.bin", map); write("terrain.bin", terrainData(heights, process.argv.includes("--streets") ? r.lands : undefined));
write("net.json", JSON.stringify({ streetSurvey: 1, promenades:pedestrianPaths(city.read("walks.json")), nodes, signals: lit, edges: [...edges, ...motor], rails: lines(tiles), terrain: city.manifest.terrain, terrains, walk: { x0: r.x0, z0: r.z0, w, h }, tops: { x0: r.x0, z0: r.z0, w: tw, h: th, step: STEP * stride } }));
const count = [0, 0, 0, 0]; for (const v of map) count[v]++; console.log(`${edges.length} edges, ${motor.length} of expressways, ${lit.length} nodes with lights, ${posts.length} posts added, ${JSON.stringify(count)} m² by kind`);

if (process.argv.includes("--streets")) {
  // Include the changes car parks make to the raster, as in bake/city.ts.
  const parks = carParks(city), raster = compact(r);
  writeArchive(join(out, "survey.zst"), { firsts, posts, parks, raster });
  console.log(`${w} × ${h} m, ${raster.ground.length} runs from ${r.ground.length} half-metre samples`);
}
