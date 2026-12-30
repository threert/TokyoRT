// node bake/afar.ts <tiles dir> <out> [metres of the raster | --streets]: the city as it is seen from afar, all of it: blocks of 128 m,
// quarters of 512 m in afar.bin, and districts of 2 km in whole.bin, of which everybody reads the beginning at the start. It goes on
// where it was stopped, and leaves alone what is there. ONLY=x0,z0,x1,z1:
// just those quarters, again, to try something out.
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, statSync, truncateSync, writeSync } from "node:fs";
import { join } from "node:path";
import type { MeshRecord } from "@threert/three/virtual";
import { DISTRICT, QUARTER, type AfarJob, type AfarResult, type Afar } from "./city/afar-worker.ts";
import { parts } from "./city/cell-worker.ts";
import { City, type Shared } from "./city/data.ts";
import { readArchive } from "./streets/archive.ts";
import { outlook } from "./city/mass.ts";
import { crew } from "./crew.ts";

const [tiles, out = "city", step = "1"] = process.argv.slice(2), t = performance.now(), seconds = () => ((performance.now() - t) / 1000).toFixed(0);
mkdirSync(out, { recursive: true });
// A building must look the same from near and from afar. What it is depends on whether it stands at a street, which a coarser
// raster may answer otherwise: so the buildings that have cells are asked as the bake of the cells asks them.
// The player can open any block. Use the exact same survey as the near generator
// for every district, including the secondary areas.
const survey = step === "--streets" ? readArchive<Shared>(join(out, "survey.zst")) : undefined;
const views = survey ? undefined : (() => {
  const near = new City(tiles.split("+")[0]); near.number(); near.rasterize(); const all = near.manifest.tiles.flatMap(t => near.tile(t.x, t.z)!.buildings), v = new Float32Array(new SharedArrayBuffer((all.length + 1) * 16));
  for (const q of all) { const o = outlook(q, near); v.set([o.width, o.lift, +o.street, +o.corner], q.id * 4); } return v;
})();
const city = new City(tiles, survey), firsts = survey?.firsts ?? city.number();
const raster = survey?.raster ?? city.rasterize(+step), mean = (JSON.parse(readFileSync(join(out, "signs.json"), "utf8")) as { mean: number[][] }).mean;
const list = join(out, "afar.ndjson"), bin = join(out, "afar.bin"), have = new Set<string>(), quarters = new Map<string, { x: number; z: number; mesh: MeshRecord }>(), ends = [0, 0]; let kept = 0;
const file = (level: number) => level === 3 ? 1 : 0, known = (o: { level: number; x: number; z: number; mesh: MeshRecord }) => { if (o.level === 2) quarters.set(`${o.x}_${o.z}`, { x: o.x, z: o.z, mesh: o.mesh }); };
if (existsSync(list)) for (const line of readFileSync(list, "utf8").split("\n")) { if (!line.endsWith("}")) continue; const o = JSON.parse(line); kept += Buffer.byteLength(line) + 1; known(o); if (!process.env.ONLY) have.add(`${o.level}_${o.x}_${o.z}`); ends[file(o.level)] = Math.max(ends[file(o.level)], Math.ceil((o.rays.offset + o.rays.bytes) / 4) * 4); }
const files = [bin, join(out, "whole.bin")].map((f, k) => { if (existsSync(f) && statSync(f).size > ends[k]) truncateSync(f, ends[k]); return { fd: openSync(f, "a"), at: ends[k] }; }); if (existsSync(list)) truncateSync(list, kept); const log = openSync(list, "a");
const append = (f: { fd: number; at: number }, bytes: Uint8Array) => { const from = f.at, pad = (4 - bytes.length % 4) % 4; writeSync(f.fd, bytes); if (pad) writeSync(f.fd, new Uint8Array(pad)); f.at += bytes.length + pad; return from; };
const put = (level: number, x: number, z: number, { built, leaves, rays: { bytes, ...rays } }: Afar) => { const f = files[file(level)]; built.record.offset = append(f, built.bytes); if (leaves) leaves.record.offset = append(f, leaves.bytes); const o = { level, x, z, mesh: built.record, ...(leaves && { leaves: leaves.record }), rays: { offset: append(f, bytes), bytes: bytes.length, ...rays } }; known(o); writeSync(log, JSON.stringify(o) + "\n"); };

const only = process.env.ONLY?.split(",").map(Number), squares = new Map<string, AfarJob>(); for (const { x, z } of city.manifest.tiles) { const X = Math.floor(x * 256 / QUARTER), Z = Math.floor(z * 256 / QUARTER); if (only && (X < only[0] || Z < only[1] || X > only[2] || Z > only[3])) continue; if (!have.has(`2_${X}_${Z}`)) squares.set(`${X}_${Z}`, { x: X, z: Z }); }
const N = DISTRICT / QUARTER, run = new URL("city/afar-worker.ts", import.meta.url), data = { tiles, shared: { raster, firsts, posts: [], views }, mean, kit: new Map([...(await parts(out)).far].filter(([n]) => /^(tree|leaf|road|lamp|prop)\./.test(n))) }; let triangles = 0, done = 0;
console.log(`read in ${seconds()} s, ${squares.size} quarters to do`);
await crew<AfarJob, AfarResult>(run, [...squares.values()], (r, j) => {
  triangles += r.triangles; for (const { x, z, ...b } of r.blocks) put(1, x, z, b); if (!r.whole) return; put(2, j.x, j.z, r.whole);
  if (++done % 100 === 0) console.log(`${done} of ${squares.size} quarters, ${seconds()} s, ${(files[0].at / 1e6).toFixed(0)} MB`);
}, data, 60);
const districts = new Map<string, Extract<AfarJob, { bin: string }>>(); for (const q of quarters.values()) { const x = Math.floor(q.x / N), z = Math.floor(q.z / N), k = `${x}_${z}`; if (have.has(`3_${k}`)) continue; let d = districts.get(k); if (!d) districts.set(k, d = { x, z, bin, quarters: [] }); d.quarters.push(q); }
if (!only) await crew<AfarJob, AfarResult>(run, [...districts.values()].slice(0, +(process.env.FIRST ?? Infinity)), (r, j) => { put(3, j.x, j.z, r.whole!); }, data);
for (const f of files) closeSync(f.fd); closeSync(log);
console.log(`${done} quarters, ${districts.size} districts, ${(triangles / 1e6).toFixed(2)} M triangles, ${files.map(f => (f.at / 1e6).toFixed(1)).join(" + ")} MB, ${seconds()} s`);
