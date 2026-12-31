// node bake/world.ts <tiles dir> <out>: the index of what has been baked so far, at any time. `world.json` has what is there from
// the start: the districts and the quarters. What lies in a quarter, its blocks and cells, is a piece of `index.bin`.
import { crowned } from "./layers.ts";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BUCKETS, bucketOf, sizeOf, type MeshRecord, type PackIndex } from "@threert/three/virtual";
import { BLOCK, DISTRICT, QUARTER } from "./city/afar-worker.ts";
import { CELL, City } from "./city/data.ts";
import { parkingForCells } from "./parking.ts";
import { PARKING } from "../src/parking.ts";
import { holds } from "./numbers.ts";

const [tiles, out = "city"] = process.argv.slice(2), lines = (name: string): any[] => { const f = join(out, name); return existsSync(f) ? readFileSync(f, "utf8").split("\n").filter(l => l.endsWith("}")).map(l => JSON.parse(l)) : []; };
if (existsSync(join(out, "preview-only.json"))) throw new Error("Preview cells have no native city index");
// What was baked again stands further down.
const baked = [...new Map(lines("cells.ndjson").map(c => [`${c.x}_${c.z}`, c])).values()], afar = [...new Map(lines("afar.ndjson").map(c => [`${c.level}_${c.x}_${c.z}`, c])).values()], kit = (JSON.parse(readFileSync(join(out, "kit.json"), "utf8")) as PackIndex).meshes, pieces = kit.map(m => m.name), crowns = kit.filter(m => crowned(m.name, m.size)).map(m => m.name);
// The parts of a cell that was baked when they had other numbers would be any parts at all: it stands without them.
const strange = baked.filter(c => !holds(pieces, c.kit)); for (const c of strange) { c.counts = []; c.side = { ...c.side, placed: c.side.bytes, parts: 0 }; }
if (strange.length) console.warn(`${strange.length} of ${baked.length} cells were baked with another kit and stand without their parts: bake them again`);
/** Without what follows from the rest. */
const mesh = ({ name, offset, bytes, center, radius, size, steps }: MeshRecord) => { void name; const r = (v: number) => +v.toFixed(3); /* The errors to the last digit: they are compared with those of the clusters. */ return { offset, bytes, center: center.map(r), radius: r(radius), size: size.map(r), steps: steps.flatMap(s => [s.error, s.clusters, s.vertices, s.refs, s.triangles, s.offset, s.bytes]) }; };

// Room for the parts of the cells that can be near at once: those that begin within so many metres of the eye. The GPU notes for
// each cluster of each place whether it was seen, so places cost memory. The few eyes that would need more than there is, over
// the largest lawns and stations, see the furthest cells as one mesh a little sooner.
const MEMORY = 280 * 2 ** 20;
/** Metres inside which a cell is drawn from its parts. It stays so for a fifth longer. From here on the other version of it is
 *  within a pixel. */
const NEAR = 72, REACH = NEAR * 1.2 + 4, STEPS = 4;
/** What lies within so many metres of an eye always has its places, whatever the others go without. */
const CLOSE = 12;
// A block gives way to its cells when all four are there.
const N = BLOCK / CELL, four = new Map<string, number>(), home = (c: any) => `${Math.floor(c.x / N)}_${Math.floor(c.z / N)}`; for (const c of baked) four.set(home(c), (four.get(home(c)) ?? 0) + 1); const cells = baked.filter(c => four.get(home(c)) === N * N);
const at = new Map(cells.map(c => [`${c.x}_${c.z}`, c])), sum = new Float64Array(pieces.length), needs = pieces.map(() => new Float32Array(cells.length * STEPS ** 2)), close = new Float64Array(pieces.length), least = new Float64Array(pieces.length); let eye = 0;
const R = Math.ceil(REACH / CELL), gap = (i: number, e: number) => Math.max(0, i * CELL - e, e - (i + 1) * CELL);
for (const c of cells) for (let v = 0; v < STEPS; v++) for (let u = 0; u < STEPS; u++) {
  // Eyes in the middle of the squares of a grid: none is further from one than half of its diagonal.
  const ex = (u + 0.5) / STEPS * CELL, ez = (v + 0.5) / STEPS * CELL, slack = CELL / STEPS * Math.SQRT1_2, reach = REACH + slack; sum.fill(0); close.fill(0);
  for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const far = Math.hypot(gap(i, ex), gap(j, ez)), o = far <= reach && at.get(`${c.x + i}_${c.z + j}`); if (o) for (let k = 0; k < o.counts.length; k += 2) { sum[o.counts[k]] += o.counts[k + 1]; if (far <= CLOSE + slack) close[o.counts[k]] += o.counts[k + 1]; } }
  for (let k = 0; k < sum.length; k++) { needs[k][eye] = sum[k]; least[k] = Math.max(least[k], close[k]); } eye++;
}
const cost = kit.map(m => sizeOf(m.steps.at(-1)!.clusters) * 4), room = (n: number) => Math.ceil(n * 1.02) + 16;
/** For each part the eyes by how many they need, the most first, and how many of them go without. */
const ranks = needs.map(n => Uint32Array.from(n.keys()).sort((a, b) => n[b] - n[a])), cut = new Uint32Array(kit.length), tight = new Set<number>(), needed = (k: number, c: number) => needs[k][ranks[k][c]] ?? 0;
let memory = kit.reduce((a, _, k) => a + room(needed(k, 0)) * cost[k], 0);
// Always give up what saves the most for each eye that has to go without.
while (memory > MEMORY) {
  let best = -1, to = 0, saved = 0, worth = 0;
  for (let k = 0; k < kit.length; k++) for (const more of [16, 128, 1024, 8192]) {
    const c = cut[k] + more; if (c >= eye || needed(k, c) < least[k]) break;
    const less = (room(needed(k, cut[k])) - room(needed(k, c))) * cost[k]; let n = 1; for (let q = cut[k]; q < c; q++) if (!tight.has(ranks[k][q])) n++;
    if (less / n > worth) { worth = less / n; best = k; to = c; saved = less; }
  }
  if (best < 0) break;
  for (let q = cut[best]; q < to; q++) tight.add(ranks[best][q]); cut[best] = to; memory -= saved;
}
const capacity = kit.map((_, k) => room(needed(k, cut[k])));
// And how many meshes there are of each size, which are drawn together.
const sizes: Record<string, Record<number, number>> = {}, count = (what: string, r?: MeshRecord) => { if (!r) return; const s = sizes[what] ??= {}, b = BUCKETS[bucketOf(r.steps.at(-1)!.clusters)][0]; s[b] = (s[b] ?? 0) + 1; };
for (const c of cells) { count("near", c.near); count("far", c.far); count("leaves", c.leaves); } for (const a of afar) { count(["", "block", "quarter", "district"][a.level], a.mesh); count("crowns", a.leaves); }

const quarters = new Map<string, { cells: any[]; blocks: any[] }>(), of = (x: number, z: number, n: number) => { const k = `${Math.floor(x / n)}_${Math.floor(z / n)}`; let q = quarters.get(k); if (!q) quarters.set(k, q = { cells: [], blocks: [] }); return q; };
for (const { x, z, near, far, leaves, shade, side } of cells) of(x, z, QUARTER / CELL).cells.push({ x, z, near: mesh(near), far: mesh(far), ...(leaves && { leaves: mesh(leaves) }), shade, side });
for (const a of afar) if (a.level === 1) of(a.x, a.z, QUARTER / BLOCK).blocks.push({ x: a.x, z: a.z, mesh: mesh(a.mesh), ...(a.leaves && { leaves: mesh(a.leaves) }), rays: a.rays });
const chunks: Buffer[] = []; let offset = 0; const whole = (level: number) => afar.filter(a => a.level === level).map(a => { const node = { x: a.x, z: a.z, mesh: mesh(a.mesh), rays: a.rays }, q = level === 2 ? quarters.get(`${a.x}_${a.z}`) : undefined; if (!q) return node; const b = Buffer.from(JSON.stringify(q)); chunks.push(b); offset += b.length; return { ...node, at: [offset - b.length, b.length] }; });
const world = { version: 2, detail: cells.flatMap(({ x, z }) => [x, z]), near: NEAR, cell: CELL, block: BLOCK, quarter: QUARTER, district: DISTRICT, pieces, crowns, capacity, sizes, districts: whole(3), quarters: whole(2), attribution: new City(tiles).manifest.attribution };
if (cells.length) writeFileSync(join(out, PARKING), JSON.stringify(parkingForCells(out, CELL, cells, pieces)));
writeFileSync(join(out, "index.bin"), Buffer.concat(chunks)); writeFileSync(join(out, "world.json"), JSON.stringify(world));
console.log(`${cells.length} cells of ${baked.length}, ${world.quarters.length} quarters, ${world.districts.length} districts; index ${(offset / 1e6).toFixed(1)} MB, ${((cells.length ? offset / cells.length : 0) / 1e3).toFixed(1)} KB a cell; room for ${capacity.reduce((a, b) => a + b, 0)} parts near, ${(memory / 2 ** 20).toFixed(0)} MB, tight at ${(tight.size / Math.max(1, eye) * 100).toFixed(2)}% of places`);
