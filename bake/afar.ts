// node bake/afar.ts <tiles dir> <out> [metres of the raster]: the city as it is seen from afar, all of it: blocks of 128 m,
// quarters of 512 m, districts of 2 km. It goes on where it was stopped, and leaves alone what is there. ONLY=x0,z0,x1,z1:
// just those quarters, again, to try something out.
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, statSync, truncateSync, writeSync } from "node:fs";
import { join } from "node:path";
import { DISTRICT, QUARTER, type AfarJob, type AfarResult, type Afar, type Placed } from "./city/afar-worker.ts";
import { parts } from "./city/cell-worker.ts";
import { City } from "./city/data.ts";
import { outlook } from "./city/mass.ts";
import { crew } from "./crew.ts";

const [tiles, out = "city", step = "1"] = process.argv.slice(2), t = performance.now(), seconds = () => ((performance.now() - t) / 1000).toFixed(0);
mkdirSync(out, { recursive: true });
// A building must look the same from near and from afar. What it is depends on whether it stands at a street, which a coarser
// raster may answer otherwise: so the buildings that have cells are asked as the bake of the cells asks them.
const views = (() => {
  const near = new City(tiles.split("+")[0]); near.number(); near.rasterize(); const all = near.manifest.tiles.flatMap(t => near.tile(t.x, t.z)!.buildings), v = new Float32Array(new SharedArrayBuffer((all.length + 1) * 16));
  for (const q of all) { const o = outlook(q, near); v.set([o.width, o.lift, +o.street, +o.corner], q.id * 4); } return v;
})();
const city = new City(tiles), firsts = city.number(), raster = city.rasterize(+step), mean = (JSON.parse(readFileSync(join(out, "signs.json"), "utf8")) as { mean: number[][] }).mean;
const list = join(out, "afar.ndjson"), bin = join(out, "afar.bin"), have = new Set<string>(); let end = 0, kept = 0;
if (existsSync(list)) for (const line of readFileSync(list, "utf8").split("\n")) { if (!line.endsWith("}")) continue; const o = JSON.parse(line); kept += Buffer.byteLength(line) + 1; if (!process.env.ONLY) have.add(`${o.level}_${o.x}_${o.z}`); end = Math.max(end, Math.ceil((o.rays.offset + o.rays.bytes) / 4) * 4); }
if (existsSync(bin) && statSync(bin).size > end) truncateSync(bin, end); if (existsSync(list)) truncateSync(list, kept);
const fd = openSync(bin, "a"), log = openSync(list, "a"); let at = end;
const append = (bytes: Uint8Array) => { const from = at, pad = (4 - bytes.length % 4) % 4; writeSync(fd, bytes); if (pad) writeSync(fd, new Uint8Array(pad)); at += bytes.length + pad; return from; };
const put = (level: number, x: number, z: number, { built, leaves, rays: { bytes, ...rays } }: Afar) => { built.record.offset = append(built.bytes); if (leaves) leaves.record.offset = append(leaves.bytes); writeSync(log, JSON.stringify({ level, x, z, mesh: built.record, ...(leaves && { leaves: leaves.record }), rays: { offset: append(bytes), bytes: bytes.length, ...rays } }) + "\n"); };

const only = process.env.ONLY?.split(",").map(Number), squares = new Map<string, AfarJob>(); for (const { x, z } of city.manifest.tiles) { const X = Math.floor(x * 256 / QUARTER), Z = Math.floor(z * 256 / QUARTER); if (only && (X < only[0] || Z < only[1] || X > only[2] || Z > only[3])) continue; if (!have.has(`2_${X}_${Z}`)) squares.set(`${X}_${Z}`, { x: X, z: Z }); }
const districts = new Map<string, Placed[]>(), N = DISTRICT / QUARTER, run = new URL("city/afar-worker.ts", import.meta.url), data = { tiles, shared: { raster, firsts, posts: [], views }, mean, kit: new Map([...(await parts(out)).far].filter(([n]) => /^(tree|leaf|road|lamp|prop)\./.test(n))) }; let triangles = 0, done = 0;
console.log(`read in ${seconds()} s, ${squares.size} quarters to do`);
await crew<AfarJob, AfarResult>(run, [...squares.values()], (r, j) => {
  triangles += r.triangles; for (const { x, z, ...b } of r.blocks) put(1, x, z, b); if (!r.whole) return; put(2, j.x, j.z, r.whole);
  const X = Math.floor(j.x / N), Z = Math.floor(j.z / N), key = `${X}_${Z}`, l = districts.get(key) ?? []; districts.set(key, l); l.push({ x: (j.x - X * N) * QUARTER, z: (j.z - Z * N) * QUARTER, mesh: r.slim! });
  if (++done % 100 === 0) console.log(`${done} of ${squares.size} quarters, ${seconds()} s, ${(at / 1e6).toFixed(0)} MB`);
}, data, 60);
if (!only) await crew<AfarJob, AfarResult>(run, [...districts].map(([key, parts]) => { const [x, z] = key.split("_").map(Number); return { x, z, parts }; }), (r, j) => { put(3, j.x, j.z, r.whole!); }, data);
closeSync(fd); closeSync(log);
console.log(`${done} quarters, ${districts.size} districts, ${(triangles / 1e6).toFixed(2)} M triangles, ${(at / 1e6).toFixed(1)} MB, ${seconds()} s`);
