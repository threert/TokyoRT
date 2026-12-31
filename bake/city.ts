// node bake/city.ts <tiles dir> <out dir> [x0 z0 x1 z1]: bakes the cells of 64 m from (x0, z0) up to and with (x1, z1).
// Cells that are in <out>/cells.ndjson already are left as they are: a bake that was stopped goes on where it was.
// bake/world.ts makes the index of what there is, at any time. LATER=1 leaves out the cells that elevated roads cross, REDO=1
// bakes cells again that are there: the later ones count, and those that come out as they were are left alone. AGAIN="62 62,52,64,54":
// those with a building over 62 m, and boxes. DRAFT=1: only the finest detail of each cell, several times sooner, to look at from nearby.
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, statSync, truncateSync, writeSync } from "node:fs";
import { join } from "node:path";
import type { MeshRecord, PackIndex } from "@threert/three/virtual";
import { parts, type CellData, type CellJob, type CellResult } from "./city/cell-worker.ts";
import { CELL, City } from "./city/data.ts";
import { surveyOf } from "./city/survey.ts";
import type { Shell } from "./city/shell.ts";
import { crew } from "./crew.ts";
import { numbering } from "./numbers.ts";

const [tiles, out = "city", ...box] = process.argv.slice(2), t = performance.now(), seconds = () => ((performance.now() - t) / 1000).toFixed(0);
mkdirSync(out, { recursive: true });
const draft = !!process.env.DRAFT, shared = surveyOf(tiles);
const city = new City(tiles, shared), { bounds: b } = city.manifest;
const [x0, z0, x1, z1] = box.length ? box.map(Number) : [Math.floor(b.minX / CELL), Math.floor(b.minZ / CELL), Math.floor(b.maxX / CELL), Math.floor(b.maxZ / CELL)], few = await parts(out);
const pieces = (JSON.parse(readFileSync(join(out, "kit.json"), "utf8")) as PackIndex).meshes.map(m => m.name), numbers = numbering(pieces);

/** Files that parts are appended to, and the list of what is in them. */
const preview = existsSync(join(out, "preview-only.json"));
const list = join(out, "cells.ndjson"), names = ["near", "far", "side"], ends = [0, 0, 0], have = new Map<string, { hash?: string; draft?: boolean }>(); let kept = 0;
const reach = (o: { near: MeshRecord; far: MeshRecord; leaves?: MeshRecord; side: { offset: number; bytes: number } }) => [o.near, o.far ?? { offset: 0, bytes: 0 }, o.side].map((r, k) => Math.max(ends[k], r.offset + r.bytes, k === 1 && o.leaves ? o.leaves.offset + o.leaves.bytes : 0));
if (existsSync(list)) for (const line of readFileSync(list, "utf8").split("\n")) { if (!line.endsWith("}")) continue; const o = JSON.parse(line); kept += Buffer.byteLength(line) + 1; have.set(`${o.x},${o.z}`, { hash: o.hash, draft: o.draft }); reach(o).forEach((v, k) => { ends[k] = Math.ceil(v / 4) * 4; }); }
const files = names.map((n, k) => { const f = join(out, `${n}.bin`); if (existsSync(f) && statSync(f).size > ends[k]) truncateSync(f, ends[k]); return { fd: openSync(f, "a"), at: ends[k] }; }); if (existsSync(list)) truncateSync(list, kept); const log = openSync(list, "a");
const append = (f: { fd: number; at: number }, bytes: Uint8Array) => { const at = f.at, pad = (4 - bytes.length % 4) % 4; writeSync(f.fd, bytes); if (pad) writeSync(f.fd, new Uint8Array(pad)); f.at += bytes.length + pad; return at; };
const later = new Set<string>(); if (process.env.LATER) for (const { edges } of city.read("roads.json")) for (const e of edges) if (e.flyover) for (let i = 3; i < e.pts.length; i += 3) { const [ax, , az, bx, , bz] = e.pts.slice(i - 3, i + 3), n = Math.ceil(Math.hypot(bx - ax, bz - az) / 8) || 1; for (let k = 0; k <= n; k++) for (const [u, v] of [[-14, -14], [14, -14], [-14, 14], [14, 14]]) later.add(`${Math.floor((ax + (bx - ax) * k / n + u) / CELL)},${Math.floor((az + (bz - az) * k / n + v) / CELL)}`); }
const again = new Set<string>(), [over, ...boxes] = (process.env.AGAIN ?? "").split(" "); if (over) for (const { x, z } of city.manifest.tiles) for (const q of city.tile(x, z)!.buildings) if (q.height > +over) again.add(`${Math.floor(q.x / CELL)},${Math.floor(q.z / CELL)}`); for (const b of boxes) { const [a, c, d, e] = b.split(",").map(Number); for (let z = c; z <= e; z++) for (let x = a; x <= d; x++) again.add(`${x},${z}`); }
/** ONLY="a,b,c,d …": just the cells of these boxes. */
const only = process.env.ONLY?.split(" ").map(b => b.split(",").map(Number)), wanted = (x: number, z: number) => !only || only.some(([a, c, d, e]) => x >= a && z >= c && x <= d && z <= e);
const jobs: CellJob[] = []; for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (wanted(x, z) && (process.env.REDO || !have.has(`${x},${z}`) || again.has(`${x},${z}`)) && !later.has(`${x},${z}`) && city.tile(Math.floor(x * CELL / 256), Math.floor(z * CELL / 256))) { const was = have.get(`${x},${z}`); jobs.push({ x, z, was: was?.draft && !draft ? undefined : was?.hash }); }
// Squares of 512 m one after the other, those first that people come to see: what is done early is a city already.
const HEARTS = [[0, 0], [-5, 3342], [5900, 1950], [6022, 928], [6563, -976], [4062, 3442]];
const far = (j: CellJob) => { const q = [Math.floor(j.x / 8), Math.floor(j.z / 8)]; return [Math.min(...HEARTS.map(([x, z]) => Math.hypot((q[0] + 0.5) * 512 - x, (q[1] + 0.5) * 512 - z))), q[1], q[0], j.z, j.x]; }; jobs.sort((p, q) => { const a = far(p), c = far(q), k = a.findIndex((v, i) => v !== c[i]); return k < 0 ? 0 : a[k] - c[k]; });
console.log(`read in ${seconds()} s, ${have.size} cells are there, ${jobs.length} to do${later.size ? `, ${later.size} for later` : ""}`);

const total = { near: 0, far: 0, rays: 0, shade: 0, parts: 0 }, ms = [0, 0, 0, 0]; let done = 0, made = 0, same = 0;
await crew<CellJob, CellResult>(new URL("city/cell-worker.ts", import.meta.url), jobs, (r, j) => {
  done++; r.ms.forEach((v, i) => { ms[i] += v; });
  if (preview && r.near) {
    r.near.record.offset = append(files[0], r.near.bytes);
    const side = { offset: append(files[2], r.placed), bytes: r.placed.length, placed: 0, parts: r.parts };
    writeSync(log, JSON.stringify({ x: j.x, z: j.z, hash: r.hash, near: r.near.record, side, kit: numbers }) + "\n");
    made++; total.near += r.triangles.near; total.parts += r.parts;
    console.log(`${done} of ${jobs.length} cells, ${seconds()} s`);
    return;
  }
  if (r.same) same++; if (!r.near || !r.far || !r.rays || !r.shade) return;
  r.near.record.offset = append(files[0], r.near.bytes); r.far.record.offset = append(files[1], r.far.bytes); if (r.leaves) r.leaves.record.offset = append(files[1], r.leaves.bytes);
  const put = ({ bytes, ...s }: Shell) => ({ offset: append(files[2], bytes), bytes: bytes.length, ...s }), shade = put(r.shade), shells = r.rays.map(put), placed = append(files[2], r.placed), { offset } = shells[0], counts: number[] = []; r.counts.forEach((n, k) => { if (n) counts.push(k, n); });
  writeSync(log, JSON.stringify({ x: j.x, z: j.z, hash: r.hash, ...(draft && { draft }), near: r.near.record, far: r.far.record, ...(r.leaves && { leaves: r.leaves.record }), shade, side: { offset, bytes: placed + r.placed.length - offset, shells: shells.map(s => ({ ...s, offset: s.offset - offset })), placed: placed - offset, parts: r.parts }, kit: numbers, counts }) + "\n");
  made++; total.near += r.triangles.near; total.far += r.triangles.far; total.rays += r.triangles.rays; total.shade += r.triangles.shade; total.parts += r.parts;
  if (done % 100 === 0) console.log(`${done} of ${jobs.length} cells, ${seconds()} s, ${files.map(f => (f.at / 1e9).toFixed(1)).join(" + ")} GB`);
}, { tiles, out, shared, pieces, parts: few, draft, preview } satisfies CellData, 120);
for (const f of files) closeSync(f.fd); closeSync(log);
const k = Math.max(1, made), mb = (v: number) => (v / 1e6).toFixed(1);
console.log(`${made} cells in ${seconds()} s${same ? `, ${same} as they were` : ""}. Per cell: near ${total.near / k | 0} triangles and ${total.parts / k | 0} parts, far ${total.far / k | 0}, rays ${total.rays / k | 0} and ${total.shade / k | 0} from afar; ms ${ms.map(v => (v / k).toFixed(0)).join(" ")}. Files ${files.map(f => mb(f.at)).join(" + ")} MB`);
